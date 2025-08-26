const express = require('express');
const puppeteer = require('puppeteer');
const fs = require('fs');
const fsPromises = require('fs').promises;
const path = require('path');
const logger = require('./utils/logger');
const config = require('./utils/config');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Serve room page
app.get('/room', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'room.html'));
});

app.get('/', (req, res) => {
    res.redirect('/room');
});

// Global variables
let browser = null;
let page = null;
let isRestartingRoom = false;
let activeRoomId = null; // Store the active room ID to prevent multiple rooms
let permanentRoomLink = null; // Store permanent room link
let roomCreationInProgress = false; // Prevent multiple simultaneous room creation
let roomStatus = {
    isActive: false,
    lastHeartbeat: null,
    playersCount: 0,
    roomName: '',
    startTime: null,
    restartCount: 0,
    lastRestartTime: null,
    browserConnected: false,
    pageConnected: false,
    roomId: null,
    roomLink: null
};

// Room link endpoint - returns the SAME permanent room
app.get('/api/room-link', async (req, res) => {
    try {
        // 🔒 ALWAYS return the permanent room link if available
        if (permanentRoomLink && activeRoomId) {
            const roomData = {
                link: permanentRoomLink,
                roomId: activeRoomId,
                roomName: roomStatus.roomName || 'RHL TOURNAMENT',
                players: roomStatus.playersCount || 0,
                hasRoom: true,
                isPermanent: true,
                status: roomStatus.isActive ? 'active' : 'inactive'
            };
            
            // Try to get live player count if possible
            if (page && !page.isClosed()) {
                try {
                    const liveData = await page.evaluate(() => {
                        try {
                            return {
                                players: window.room && window.room.getPlayerList ? window.room.getPlayerList().length : 0,
                                roomName: window.room && window.room.name || null
                            };
                        } catch (error) {
                            return null;
                        }
                    });
                    
                    if (liveData) {
                        roomData.players = liveData.players;
                        if (liveData.roomName) roomData.roomName = liveData.roomName;
                    }
                } catch (error) {
                    // Ignore live data errors, use cached data
                }
            }
            
            return res.json(roomData);
        }
        
        // Fallback to old method if no permanent room
        if (!page || page.isClosed()) {
            return res.json({ 
                error: 'Room not available', 
                link: null,
                isPermanent: false 
            });
        }
        
        const roomData = await page.evaluate(() => {
            try {
                return {
                    link: window.roomLink || (window.room && window.room.link) || null,
                    roomName: window.room && window.room.name || 'Unknown',
                    players: window.room && window.room.getPlayerList ? window.room.getPlayerList().length : 0,
                    hasRoom: typeof window.room !== 'undefined',
                    isPermanent: false
                };
            } catch (error) {
                return { error: error.message, link: null, isPermanent: false };
            }
        });
        
        res.json(roomData);
    } catch (error) {
        res.json({ 
            error: error.message, 
            link: permanentRoomLink || null,
            isPermanent: !!permanentRoomLink
        });
    }
});

// Enhanced health check endpoint
app.get('/health', (req, res) => {
    const now = new Date();
    const memUsage = process.memoryUsage();
    
    const status = {
        server: 'running',
        timestamp: now.toISOString(),
        room: {
            isActive: roomStatus.isActive,
            browserConnected: roomStatus.browserConnected,
            pageConnected: roomStatus.pageConnected,
            playersCount: roomStatus.playersCount,
            roomName: roomStatus.roomName
        },
        uptime: {
            process: process.uptime(),
            server: roomStatus.startTime ? Math.floor((now - roomStatus.startTime) / 1000) : 0
        },
        memory: {
            used: Math.round(memUsage.heapUsed / 1024 / 1024),
            total: Math.round(memUsage.heapTotal / 1024 / 1024),
            external: Math.round(memUsage.external / 1024 / 1024)
        },
        heartbeat: {
            last: roomStatus.lastHeartbeat,
            ageSeconds: roomStatus.lastHeartbeat ? Math.floor((now - roomStatus.lastHeartbeat) / 1000) : null
        },
        restarts: {
            count: roomStatus.restartCount,
            lastRestart: roomStatus.lastRestartTime
        },
        health: roomStatus.isActive && roomStatus.browserConnected && roomStatus.pageConnected ? 'healthy' : 'unhealthy'
    };
    
    const httpStatus = status.health === 'healthy' ? 200 : 503;
    res.status(httpStatus).json(status);
});

// Status endpoint for monitoring
app.get('/status', (req, res) => {
    const enhancedStatus = {
        ...roomStatus,
        permanentRoom: {
            isActive: !!activeRoomId,
            roomId: activeRoomId,
            roomLink: permanentRoomLink,
            creationInProgress: roomCreationInProgress
        },
        server: {
            uptime: process.uptime(),
            memoryUsage: process.memoryUsage(),
            timestamp: new Date().toISOString()
        }
    };
    
    res.json(enhancedStatus);
});

// Enhanced manual restart endpoint
app.post('/restart', async (req, res) => {
    logger.info('Manual restart requested via API');
    
    if (isRestartingRoom || roomCreationInProgress) {
        res.status(409).json({ 
            success: false, 
            message: 'Restart or room creation already in progress' 
        });
        return;
    }
    
    // 🔒 IMPORTANT: Check if permanent room exists
    if (activeRoomId && permanentRoomLink) {
        logger.info('⚠️ Permanent room exists - restart will preserve the same room');
        res.json({ 
            success: true, 
            message: 'Permanent room active - restart not needed',
            roomId: activeRoomId,
            roomLink: permanentRoomLink,
            timestamp: new Date().toISOString()
        });
        return;
    }
    
    try {
        // Don't await the restart, return immediately
        restartRoomSafely('Manual API restart').catch(error => {
            logger.error('Manual restart failed:', error);
        });
        
        res.json({ 
            success: true, 
            message: 'Room restart initiated',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error('Failed to initiate manual restart:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to initiate restart',
            error: error.message
        });
    }
});

// Initialize Puppeteer browser with better error handling
async function initBrowser() {
    try {
        // Close existing browser if any
        await closeBrowserSafely();
        
        logger.info('Initializing new Puppeteer browser...');
        
        const browserArgs = [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--no-first-run',
            '--no-zygote',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding',
            // 🔥 ENHANCED WebRTC support for Replit containers
            '--enable-webrtc',
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            '--allow-running-insecure-content',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor',
            '--ignore-certificate-errors',
            '--ignore-ssl-errors',
            '--ignore-certificate-errors-spki-list',
            '--ignore-certificate-errors-ssl-errors',
            // 🚀 REPLIT SPECIFIC WebRTC settings
            '--force-webrtc-ip-handling-policy=default',
            '--webrtc-ip-handling-policy=default',
            '--enable-webrtc-stun-origin', 
            '--allow-loopback-in-peer-connection',
            '--enable-webrtc-srtp-aes-gcm',
            '--enable-webrtc-srtp-encrypted-headers',
            '--enable-webrtc-hide-local-ips-with-mdns=false',
            '--webrtc-max-cpu-consumption-percentage=100',
            '--enable-features=WebRTC-H264WithOpenH264FFmpeg',
            // 🌐 Network bypass for containers
            '--disable-background-networking',
            '--enable-features=NetworkService,NetworkServiceLogging',
            '--disable-ipc-flooding-protection',
            '--enforce-webrtc-ip-permission-check=false',
            '--disable-webrtc-apm-in-audio-service',
            // 🔧 Replit/Container specific fixes
            '--enable-aggressive-domstorage-flushing',
            '--enable-quic',
            '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding',
            '--single-process',
            '--disable-gpu-sandbox',
            '--disable-software-rasterizer',
            '--allow-file-access-from-files',
            '--disable-features=TranslateUI',
            '--disable-extensions-http-throttling',
            '--disable-component-extensions-with-background-pages',
            // Additional stability args
            '--disable-extensions',
            '--disable-plugins',
            '--disable-images',
            '--disable-javascript-harmony-shipping',
            '--disable-client-side-phishing-detection',
            // 🎯 Extra WebRTC flags for Replit
            '--enable-experimental-web-platform-features',
            '--enable-webrtc-hw-decoding',
            '--enable-webrtc-hw-encoding',
            '--force-fieldtrials=WebRTC-H264WithOpenH264FFmpeg/Enabled/'
        ];

        // Additional args for Render environment
        if (process.env.RENDER) {
            browserArgs.push('--single-process');
        }

        // Enhanced browser launch configuration for Linux/Replit environment
        const launchOptions = {
            headless: 'new',
            args: browserArgs,
            defaultViewport: { width: 1280, height: 720 },
            timeout: 60000 // Increased timeout for initialization
        };

        // Force use of system chromium to avoid dependency issues
        try {
            const fs = require('fs');
            const executablePath = config.PUPPETEER_EXECUTABLE_PATH;
            
            if (executablePath && fs.existsSync(executablePath)) {
                launchOptions.executablePath = executablePath;
                logger.info(`Using system Chromium at: ${executablePath}`);
            } else {
                // Try common system chromium paths
                const systemPaths = [
                    '/nix/store/qa9cnw4v5xkxyip6mb9kxqfq1z4x2dx1-chromium-138.0.7204.100/bin/chromium',
                    '/usr/bin/chromium',
                    '/usr/bin/chromium-browser',
                    '/usr/bin/google-chrome',
                    '/opt/google/chrome/chrome'
                ];
                
                let foundPath = null;
                for (const path of systemPaths) {
                    if (fs.existsSync(path)) {
                        foundPath = path;
                        break;
                    }
                }
                
                if (foundPath) {
                    launchOptions.executablePath = foundPath;
                    logger.info(`Found system Chromium at: ${foundPath}`);
                } else {
                    logger.warn('No system Chromium found, attempting bundled browser with additional flags');
                    launchOptions.args.push('--disable-dev-shm-usage', '--disable-extensions');
                }
            }
        } catch (error) {
            logger.warn('Error setting up Chromium, using default configuration:', error.message);
        }

        browser = await puppeteer.launch(launchOptions);

        // Set up browser event handlers (DISABLED auto-restart)
        browser.on('disconnected', () => {
            logger.warn('Browser disconnected event triggered - AUTO-RESTART DISABLED');
            roomStatus.browserConnected = false;
            // AUTO-RESTART DISABLED - Room will stay as single instance
        });

        roomStatus.browserConnected = true;
        logger.info('Browser initialized successfully');
        return browser;
    } catch (error) {
        logger.error('Failed to initialize browser:', error);
        roomStatus.browserConnected = false;
        throw error;
    }
}

// Safely close browser
async function closeBrowserSafely() {
    try {
        if (page && !page.isClosed()) {
            logger.info('Closing existing page...');
            await page.close().catch(err => logger.warn('Error closing page:', err));
        }
        
        if (browser && browser.connected) {
            logger.info('Closing existing browser...');
            await browser.close().catch(err => logger.warn('Error closing browser:', err));
        }
        
        browser = null;
        page = null;
        roomStatus.browserConnected = false;
        roomStatus.pageConnected = false;
    } catch (error) {
        logger.warn('Error during browser cleanup:', error);
        // Force reset even if cleanup failed
        browser = null;
        page = null;
        roomStatus.browserConnected = false;
        roomStatus.pageConnected = false;
    }
}

// Check if browser and page are healthy
async function isBrowserHealthy() {
    try {
        if (!browser || !browser.connected) {
            return false;
        }
        
        if (!page || page.isClosed()) {
            return false;
        }
        
        // Try a simple operation to test connection
        await page.evaluate(() => Date.now());
        return true;
    } catch (error) {
        logger.warn('Browser health check failed:', error.message);
        return false;
    }
}

// Geographic location - Egypt only
const GEO_LOCATIONS = [
    { code: 'eg', lat: 30.0444, lon: 31.2357, name: 'Egypt - Cairo' }
];

// Create new page and setup Haxball room with location fallback
async function createHaxballRoom(locationIndex = 0) {
    try {
        // 🔒 CRITICAL: Prevent multiple room creation
        if (roomCreationInProgress) {
            logger.warn('⚠️ Room creation already in progress, skipping...');
            return;
        }
        
        if (activeRoomId && roomStatus.isActive) {
            logger.info('✅ Active room already exists, using existing room...');
            logger.info(`🔗 Current room link: ${permanentRoomLink || roomStatus.roomLink}`);
            return;
        }
        
        roomCreationInProgress = true;
        logger.info('🔧 Creating new Haxball room...');
        
        if (!browser) {
            await initBrowser();
        }

        page = await browser.newPage();
        
        // Set up page event handlers first
        page.on('error', (error) => {
            logger.error('Page error event:', error.message);
        });
        
        page.on('pageerror', (error) => {
            logger.error('Page pageerror event:', error.message);
        });
        
        page.on('close', () => {
            logger.warn('Page close event triggered - AUTO-RESTART DISABLED');
            roomStatus.pageConnected = false;
            // AUTO-RESTART DISABLED - Room will stay as single instance
        });
        
        page.on('framedetached', (frame) => {
            logger.warn('Frame detached event:', frame.url());
        });
        
        // Enhanced WebRTC permissions and settings
        const context = browser.defaultBrowserContext();
        await context.overridePermissions('https://www.haxball.com', [
            'camera',
            'microphone',
            'notifications',
            'geolocation'
        ]);
        
        // Critical: Enhanced WebRTC configuration for better connectivity and synchronization
        await page.evaluateOnNewDocument(() => {
            // Enhanced WebRTC configuration for better connectivity and player synchronization
            if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
                navigator.mediaDevices.getUserMedia = function(constraints) {
                    return Promise.resolve({
                        getTracks: () => [],
                        addTrack: () => {},
                        removeTrack: () => {},
                        getVideoTracks: () => [],
                        getAudioTracks: () => []
                    });
                };
            }
            
            // Enhanced WebRTC configuration with improved ICE handling for player visibility
            const originalRTCPeerConnection = window.RTCPeerConnection;
            if (originalRTCPeerConnection) {
                window.RTCPeerConnection = function(config) {
                    // Enhanced ICE server configuration for better connectivity
                    const enhancedConfig = {
                        ...config,
                        iceTransportPolicy: 'all',
                        bundlePolicy: 'max-bundle',
                        rtcpMuxPolicy: 'require',
                        iceCandidatePoolSize: 15
                    };
                    
                    // Comprehensive TURN server configuration for NAT traversal
                    if (enhancedConfig && enhancedConfig.iceServers) {
                        enhancedConfig.iceServers = [...(enhancedConfig.iceServers || []), 
                            // Primary TURN servers for reliable connectivity
                            { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
                            { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
                            { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
                            { urls: "turns:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" },
                            // Enhanced STUN servers for ICE gathering
                            { urls: "stun:stun.l.google.com:19302" },
                            { urls: "stun:stun1.l.google.com:19302" },
                            { urls: "stun:stun2.l.google.com:19302" },
                            { urls: "stun:stun3.l.google.com:19302" },
                            { urls: "stun:stun4.l.google.com:19302" },
                            { urls: "stun:global.stun.twilio.com:3478" },
                            { urls: "stun:stun.cloudflare.com:3478" }
                        ];
                    }
                    
                    const connection = new originalRTCPeerConnection(enhancedConfig);
                    
                    // Enhanced connection monitoring for better player synchronization
                    connection.addEventListener('connectionstatechange', () => {
                        console.log('WebRTC Connection state:', connection.connectionState);
                        if (connection.connectionState === 'failed' || connection.connectionState === 'disconnected') {
                            console.warn('WebRTC connection issue detected - this may cause players to not see each other');
                        }
                    });
                    
                    connection.addEventListener('iceconnectionstatechange', () => {
                        console.log('ICE Connection state:', connection.iceConnectionState);
                        if (connection.iceConnectionState === 'failed') {
                            console.error('ICE connection failed - players may not be able to connect to each other');
                        }
                    });
                    
                    connection.addEventListener('icegatheringstatechange', () => {
                        console.log('ICE Gathering state:', connection.iceGatheringState);
                    });
                    
                    return connection;
                };
            }
            
            // Force consistent timestamp synchronization for game state
            window.performance = window.performance || {};
            const originalNow = window.performance.now || Date.now;
            let timeOffset = 0;
            
            window.performance.now = function() {
                return originalNow.call(this) + timeOffset;
            };
            
            // Enhanced room synchronization helper
            window.roomSyncHelper = {
                lastSyncTime: Date.now(),
                connectionChecks: 0,
                maxConnectionChecks: 5,
                checkInterval: null,
                
                startConnectionMonitoring: function() {
                    if (this.checkInterval) clearInterval(this.checkInterval);
                    
                    this.checkInterval = setInterval(() => {
                        this.connectionChecks++;
                        console.log(`Connection check #${this.connectionChecks}`);
                        
                        // Force room refresh if too many failed checks
                        if (this.connectionChecks >= this.maxConnectionChecks) {
                            console.warn('Too many connection checks - forcing room state refresh');
                            if (window.room && window.room.getPlayerList) {
                                try {
                                    const players = window.room.getPlayerList();
                                    console.log(`Room has ${players.length} players after refresh`);
                                } catch (e) {
                                    console.error('Room refresh failed:', e);
                                }
                            }
                            this.connectionChecks = 0;
                        }
                    }, 10000); // Check every 10 seconds
                }
            };
            
            // Start monitoring when room is ready
            document.addEventListener('DOMContentLoaded', () => {
                setTimeout(() => {
                    if (window.roomSyncHelper) {
                        window.roomSyncHelper.startConnectionMonitoring();
                    }
                }, 5000);
            });
        });
        
        // Navigate to Haxball
        await page.goto('https://www.haxball.com/headless', {
            waitUntil: 'networkidle2',
            timeout: 45000
        });
        
        // Wait for page to load
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Inject tournament script with proper token replacement
        const scriptContent = await fsPromises.readFile('./scripts/haxball-tournament.js', 'utf8');
        
        // Replace ALL process.env references with actual values
        let configuredScript = scriptContent;
        
        // Define all environment variable replacements
        const envReplacements = [
            { pattern: /process\.env\.HAXBALL_TOKEN \|\| \"[^\"]*\"/g, value: `"${config.HAXBALL_TOKEN}"` },
            { pattern: /process\.env\.ROOM_NAME \|\| \"[^\"]*\"/g, value: `"${config.ROOM_NAME}"` },
            { pattern: /parseInt\(process\.env\.MAX_PLAYERS\) \|\| \d+/g, value: config.MAX_PLAYERS },
            { pattern: /process\.env\.MAX_PLAYERS \|\| \d+/g, value: config.MAX_PLAYERS },
            { pattern: /process\.env\.GEO_CODE \|\| \"[^\"]*\"/g, value: `"${config.GEO_CODE}"` },
            { pattern: /parseFloat\(process\.env\.GEO_LAT\) \|\| [\d.]+/g, value: config.GEO_LAT },
            { pattern: /process\.env\.GEO_LAT \|\| [\d.]+/g, value: config.GEO_LAT },
            { pattern: /parseFloat\(process\.env\.GEO_LON\) \|\| [\d.]+/g, value: config.GEO_LON },
            { pattern: /process\.env\.GEO_LON \|\| [\d.]+/g, value: config.GEO_LON },
            { pattern: /process\.env\.DISCORD_WEBHOOK \|\| \"[^\"]*\"/g, value: `"${config.DISCORD_WEBHOOK}"` },
            { pattern: /process\.env\.DISCORD_CHANNEL_ID \|\| \"[^\"]*\"/g, value: `"${config.DISCORD_CHANNEL_ID}"` },
            { pattern: /process\.env\.DISCORD_REPORT_ROLE_ID \|\| \"[^\"]*\"/g, value: `"${config.DISCORD_REPORT_ROLE_ID}"` },
            { pattern: /process\.env\.DISCORD_INVITE \|\| \"[^\"]*\"/g, value: `"${config.DISCORD_INVITE}"` },
            { pattern: /process\.env\.OWNER_PASSWORD \|\| \"[^\"]*\"/g, value: `"${config.OWNER_PASSWORD}"` }
        ];
        
        // Apply all replacements
        envReplacements.forEach(({ pattern, value }) => {
            configuredScript = configuredScript.replace(pattern, value);
        });
        
        // Remove any remaining process.env references to prevent errors
        configuredScript = configuredScript.replace(/process\.env\./g, 'undefined /* removed process.env */ .');
        
        logger.info('🔑 Using token (first 20 chars):', config.HAXBALL_TOKEN.substring(0, 20) + '...');
        
        // Execute the configured script
        await page.evaluate(configuredScript);
        
        // Wait longer for room initialization  
        await new Promise(resolve => setTimeout(resolve, 8000));
        
        // Check if room was created and get detailed status
        const roomCreationStatus = await page.evaluate(() => {
            // Enhanced room verification
            const roomExists = typeof window.room !== 'undefined' && window.room !== null;
            const roomLink = window.roomLink || (window.room && window.room.link) || null;
            
            // Additional room verification methods
            let roomName = null;
            let roomFunctions = {};
            
            if (roomExists) {
                try {
                    roomName = window.room.name || null;
                    // Check available room functions
                    roomFunctions = {
                        hasGetPlayerList: typeof window.room.getPlayerList === 'function',
                        hasLink: typeof window.room.link !== 'undefined',
                        hasSendAnnouncement: typeof window.room.sendAnnouncement === 'function'
                    };
                } catch (error) {
                    console.error('Error checking room functions:', error);
                }
            }
            
            return {
                hasRoom: roomExists,
                roomLink: roomLink,
                errors: window.initErrors || [],
                roomName: roomName,
                hbInitCalled: window.hbInitCalled || false,
                roomObject: roomExists ? 'exists' : 'missing',
                roomFunctions: roomFunctions,
                windowKeys: Object.keys(window).filter(key => key.includes('room') || key.includes('hb')),
                debugInfo: {
                    roomType: typeof window.room,
                    roomConstructor: roomExists ? window.room.constructor.name : null,
                    hasGlobalVar: typeof room !== 'undefined'
                }
            };
        });
        
        logger.info('🎮 Room creation result:', roomCreationStatus);
        
        if (!roomCreationStatus.hasRoom) {
            logger.error('❌ Room creation failed! Detailed analysis:');
            logger.error('   - Room object:', roomCreationStatus.roomObject);
            logger.error('   - HBInit called:', roomCreationStatus.hbInitCalled);
            logger.error('   - Errors:', roomCreationStatus.errors);
            logger.error('   - Window keys:', roomCreationStatus.windowKeys);
            logger.error('   - Debug info:', roomCreationStatus.debugInfo);
            
            roomCreationInProgress = false; // Reset flag on failure
            const errorMsg = `Room creation failed! Room object is ${roomCreationStatus.roomObject}. HBInit was ${roomCreationStatus.hbInitCalled ? 'called' : 'not called'}.`;
            throw new Error(errorMsg);
        } else {
            logger.info('✅ Room created successfully!');
            logger.info('   - Room object: EXISTS');
            logger.info('   - Room functions:', roomCreationStatus.roomFunctions);
            logger.info('   - Room name:', roomCreationStatus.roomName);
            
            // 🔒 CRITICAL: Store room information permanently to prevent recreation
            if (roomCreationStatus.roomLink) {
                const roomId = roomCreationStatus.roomLink.split('c=')[1];
                activeRoomId = roomId;
                permanentRoomLink = roomCreationStatus.roomLink;
                
                logger.info('🔗 Room link:', roomCreationStatus.roomLink);
                logger.info('🆔 Room ID stored:', roomId);
                logger.info('🔒 Room marked as permanent - no recreation will occur');
            } else {
                logger.warn('⚠️ Room created but no link available - please check your token');
            }
        }
        
        // Update room status
        roomStatus.isActive = true;
        roomStatus.startTime = new Date();
        roomStatus.lastHeartbeat = new Date();
        roomStatus.pageConnected = true;
        roomStatus.roomName = roomCreationStatus.roomName || config.ROOM_NAME;
        roomStatus.roomId = activeRoomId;
        roomStatus.roomLink = permanentRoomLink;
        
        roomCreationInProgress = false; // Reset flag on success
        logger.info('✅ Haxball room created successfully with preservation mode');
        logger.info('🔒 ROOM PERSISTENCE ENABLED - This room will not be recreated');
        
    } catch (error) {
        roomCreationInProgress = false; // Reset flag on error
        logger.error('Failed to create Haxball room:', error);
        throw error;
    }
}

// Setup heartbeat monitoring
async function setupHeartbeatMonitoring() {
    try {
        // Inject heartbeat script into the page
        await page.evaluate(() => {
            // Setup heartbeat system
            window.haxballHeartbeat = {
                lastBeat: Date.now(),
                interval: null,
                start: function() {
                    this.interval = setInterval(() => {
                        this.lastBeat = Date.now();
                        // Store heartbeat data in window for external access
                        window.roomHeartbeat = {
                            timestamp: this.lastBeat,
                            playersCount: room ? room.getPlayerList().length : 0,
                            roomName: room ? 'RHL TOURNAMENT' : 'Unknown'
                        };
                    }, 5000);
                }
            };
            
            // Start heartbeat when room is initialized
            if (typeof room !== 'undefined') {
                window.haxballHeartbeat.start();
            } else {
                // Wait for room to be initialized
                const checkRoom = setInterval(() => {
                    if (typeof room !== 'undefined') {
                        window.haxballHeartbeat.start();
                        clearInterval(checkRoom);
                    }
                }, 1000);
            }
        });
        
        logger.info('Heartbeat monitoring setup complete');
    } catch (error) {
        logger.error('Failed to setup heartbeat monitoring:', error);
    }
}

// Enhanced room monitoring with better error detection
async function setupRoomMonitoring() {
    setInterval(async () => {
        try {
            // Skip monitoring if restart is in progress
            if (isRestartingRoom) {
                return;
            }
            
            // Check browser and page health first
            const browserHealthy = await isBrowserHealthy();
            
            if (!browserHealthy) {
                logger.warn('Browser/Page unhealthy detected - AUTO-RESTART DISABLED');
                return;
            }
            
            // Try to get heartbeat data
            const heartbeatData = await page.evaluate(() => {
                return window.roomHeartbeat || null;
            }).catch(error => {
                logger.warn('Failed to get heartbeat data:', error.message);
                return null;
            });
            
            if (heartbeatData) {
                roomStatus.lastHeartbeat = new Date(heartbeatData.timestamp);
                roomStatus.playersCount = heartbeatData.playersCount || 0;
                roomStatus.roomName = heartbeatData.roomName || 'Unknown';
                roomStatus.pageConnected = true;
            } else {
                roomStatus.pageConnected = false;
            }
            
            // Check if heartbeat is too old (MONITORING ONLY)
            const now = new Date();
            if (roomStatus.lastHeartbeat && (now - roomStatus.lastHeartbeat) > 45000) {
                logger.warn(`Heartbeat is stale (${Math.floor((now - roomStatus.lastHeartbeat) / 1000)}s old) - AUTO-RESTART DISABLED`);
                return;
            }
            
            // Additional check: if no heartbeat data for too long (MONITORING ONLY)
            if (!roomStatus.lastHeartbeat && roomStatus.isActive) {
                const timeSinceStart = roomStatus.startTime ? now - roomStatus.startTime : 0;
                if (timeSinceStart > 60000) { // Give 1 minute after start
                    logger.warn('No heartbeat data received after room start - AUTO-RESTART DISABLED');
                }
            }
            
        } catch (error) {
            logger.error('Room monitoring error:', error.message);
            
            // Critical errors detected (MONITORING ONLY)
            if (error.message.includes('detached') || 
                error.message.includes('Connection closed') ||
                error.message.includes('Target closed')) {
                logger.warn(`Critical monitoring error detected - AUTO-RESTART DISABLED: ${error.message}`);
            }
        }
    }, 15000); // Check every 15 seconds (reduced frequency)
}

// Enhanced room reconnection function to avoid room deletion
async function reconnectToRoom() {
    try {
        logger.info('Attempting to reconnect to existing room without deletion...');
        
        // If page exists, try to reload it instead of creating new room
        if (page && !page.isClosed()) {
            logger.info('Reloading existing page to reconnect...');
            await page.reload({ waitUntil: 'networkidle2', timeout: 30000 });
            
            // Wait for room to reinitialize
            await new Promise(resolve => setTimeout(resolve, 5000));
            
            // Check if room is back online
            const roomStatus = await page.evaluate(() => {
                return window.roomStatus || null;
            }).catch(() => null);
            
            if (roomStatus && roomStatus.isActive) {
                logger.info('Successfully reconnected to existing room!');
                return true;
            }
        }
        
        // If page doesn't exist or reload failed, try to create new page with same browser
        if (browser && !browser.disconnected) {
            logger.info('Creating new page with existing browser...');
            
            // Close old page if it exists
            if (page && !page.isClosed()) {
                await page.close().catch(() => {});
            }
            
            // Create new page without closing browser
            page = await browser.newPage();
            
            // Setup the new page with same configuration
            await setupPageForHaxball();
            
            logger.info('Successfully created new page for room reconnection!');
            return true;
        }
        
        return false;
    } catch (error) {
        logger.error('Failed to reconnect to room:', error);
        return false;
    }
}

// Setup page configuration for Haxball (extracted from createHaxballRoom)
async function setupPageForHaxball() {
    // Set up page event handlers
    page.on('error', (error) => {
        logger.error('Page error event:', error.message);
    });
    
    page.on('pageerror', (error) => {
        logger.error('Page pageerror event:', error.message);
    });
    
    page.on('close', () => {
        logger.warn('Page close event triggered - Room persistence mode');
        roomStatus.pageConnected = false;
        // Don't restart automatically, try to reconnect instead
    });
    
    page.on('framedetached', (frame) => {
        logger.warn('Frame detached event:', frame.url());
    });
    
    // Enhanced WebRTC permissions and settings
    const context = browser.defaultBrowserContext();
    await context.overridePermissions('https://www.haxball.com', [
        'camera',
        'microphone',
        'notifications',
        'geolocation'
    ]);
    
    // Apply WebRTC configuration
    await page.evaluateOnNewDocument(() => {
        // Same WebRTC setup as createHaxballRoom
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
            navigator.mediaDevices.getUserMedia = function(constraints) {
                return Promise.resolve({
                    getTracks: () => [],
                    addTrack: () => {},
                    removeTrack: () => {},
                    getVideoTracks: () => [],
                    getAudioTracks: () => []
                });
            };
        }
    });
    
    // Navigate to Haxball
    await page.goto('https://www.haxball.com/headless', {
        waitUntil: 'networkidle2',
        timeout: 45000
    });
    
    // Inject tournament script with proper token replacement
    const scriptContent = await fsPromises.readFile('./scripts/haxball-tournament.js', 'utf8');
    
    // Replace token in script to ensure correct token is used
    const configuredScript = scriptContent.replace(
        /process\.env\.HAXBALL_TOKEN \|\| \"[^\"]*\"/g,
        `"${config.HAXBALL_TOKEN}"`
    );
    
    logger.info('Using token (first 20 chars):', config.HAXBALL_TOKEN.substring(0, 20) + '...');
    
    // Execute the configured script
    await page.evaluate(configuredScript);
    
    // Wait longer for room initialization  
    await new Promise(resolve => setTimeout(resolve, 8000));
    
    // Check if room was created and get detailed status
    const roomCreationStatus = await page.evaluate(() => {
        return {
            hasRoom: typeof window.room !== 'undefined',
            roomLink: window.roomLink || (window.room && window.room.link) || null,
            errors: window.initErrors || [],
            roomName: window.room && window.room.name || null,
            hbInitCalled: window.hbInitCalled || false,
            roomObject: window.room ? 'exists' : 'missing'
        };
    });
    
    logger.info('🎮 Room creation result:', roomCreationStatus);
    
    if (!roomCreationStatus.hasRoom) {
        const errorMsg = `Room creation failed! Details: ${JSON.stringify(roomCreationStatus)}`;
        logger.error(errorMsg);
        throw new Error(errorMsg);
    } else {
        logger.info('✅ Room created successfully!');
        if (roomCreationStatus.roomLink) {
            logger.info('🔗 Room link:', roomCreationStatus.roomLink);
        } else {
            logger.warn('⚠️ Room created but no link available - possible token issue');
        }
    }
    
    // Wait for room initialization
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    roomStatus.isActive = true;
    roomStatus.pageConnected = true;
    roomStatus.startTime = new Date();
}

// Improved restart room function that preserves room when possible
async function restartRoomSafely(reason = 'Manual restart') {
    if (isRestartingRoom) {
        logger.warn('Room restart already in progress, skipping...');
        return;
    }
    
    isRestartingRoom = true;
    
    try {
        logger.info(`Attempting room recovery. Reason: ${reason}`);
        roomStatus.restartCount++;
        roomStatus.lastRestartTime = new Date();
        
        // Prevent restart loops
        if (roomStatus.restartCount > config.MAX_RESTART_COUNT) {
            logger.error(`Maximum restart count (${config.MAX_RESTART_COUNT}) reached. Stopping restart attempts.`);
            return;
        }
        
        // FIRST: Try to reconnect without deleting room
        logger.info('Step 1: Attempting reconnection without room deletion...');
        const reconnected = await reconnectToRoom();
        
        if (reconnected) {
            logger.info('Successfully reconnected without creating new room!');
            roomStatus.restartCount = Math.max(0, roomStatus.restartCount - 1); // Reduce count for successful reconnection
            return;
        }
        
        // SECOND: If reconnection failed, try room recovery with minimal disruption
        logger.info('Step 2: Reconnection failed, attempting minimal restart...');
        
        // Wait before more aggressive restart
        const waitTime = Math.min(3000 * roomStatus.restartCount, 15000);
        logger.info(`Waiting ${waitTime}ms before minimal restart...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        
        // Try to keep browser alive but close page
        if (page && !page.isClosed()) {
            await page.close().catch(() => {});
        }
        
        // ONLY if browser is also dead, then recreate everything
        if (!browser || browser.disconnected) {
            logger.info('Step 3: Browser disconnected, full restart required...');
            await closeBrowserSafely();
            await createHaxballRoom();
        } else {
            logger.info('Step 3: Browser alive, creating new page only...');
            page = await browser.newPage();
            await setupPageForHaxball();
        }
        
        logger.info('Room recovery completed successfully');
        
        // Reset restart count on successful restart
        if (roomStatus.isActive) {
            roomStatus.restartCount = 0;
        }
        
    } catch (error) {
        logger.error('Failed to recover room:', error);
        
        // Only schedule retry for critical errors
        if (roomStatus.restartCount < 3) {
            const retryDelay = Math.min(20000 * roomStatus.restartCount, 60000);
            logger.info(`Scheduling minimal recovery retry in ${retryDelay}ms...`);
            
            setTimeout(() => {
                isRestartingRoom = false;
                restartRoomSafely('Retry after failed recovery');
            }, retryDelay);
        } else {
            logger.error('Maximum recovery attempts reached. Room maintenance stopped.');
        }
        return;
    } finally {
        isRestartingRoom = false;
    }
}

// Legacy function for compatibility
async function restartRoom() {
    await restartRoomSafely('Legacy restart call');
}

// Enhanced graceful shutdown
let isShuttingDown = false;

async function gracefulShutdown(signal) {
    if (isShuttingDown) {
        logger.warn(`Already shutting down, ignoring ${signal}`);
        return;
    }
    
    isShuttingDown = true;
    logger.info(`Received ${signal}, shutting down gracefully...`);
    
    try {
        roomStatus.isActive = false;
        
        // Close browser safely with timeout
        const shutdownPromise = closeBrowserSafely();
        const timeoutPromise = new Promise(resolve => setTimeout(resolve, 10000));
        
        await Promise.race([shutdownPromise, timeoutPromise]);
        
        logger.info('Graceful shutdown completed');
    } catch (error) {
        logger.error('Error during graceful shutdown:', error);
    }
    
    process.exit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Error handling
process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    process.exit(1);
});

// Start server with better initialization
app.listen(PORT, '0.0.0.0', async () => {
    logger.info(`Server running on port ${PORT}`);
    logger.info('Initializing Haxball room...');
    
    // Initialize room with retries
    const initializeRoom = async (attempt = 1) => {
        const maxAttempts = 3;
        
        try {
            await createHaxballRoom();
            logger.info('Haxball room initialization complete');
            return;
        } catch (error) {
            logger.error(`Failed to initialize Haxball room (attempt ${attempt}/${maxAttempts}):`, error);
            
            if (attempt < maxAttempts) {
                const delay = 15000 * attempt; // Increasing delay: 15s, 30s, 45s
                logger.info(`Retrying in ${delay/1000} seconds...`);
                
                setTimeout(() => {
                    initializeRoom(attempt + 1);
                }, delay);
            } else {
                logger.error('Max initialization attempts reached. AUTO-RESTART DISABLED - Room will stay as single instance.');
            }
        }
    };
    
    await initializeRoom();
});

// Keepalive ping every 5 minutes
setInterval(() => {
    logger.info('Keepalive ping - Room status:', roomStatus.isActive ? 'Active' : 'Inactive');
}, 300000);
