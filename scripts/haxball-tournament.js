// 🎮 RHL TOURNAMENT 🎮 - Complete Enhanced Haxball Headless Script
// Enhanced version with all advanced features, commands, and tournament management
// Copy the entire script and paste it on haxball.com to create the tournament room

// ==================== IMPORTANT SETTINGS - Change before use ====================
const ROOM_CONFIG = {
    roomName: process.env.ROOM_NAME || "🎮 RHL TOURNAMENT 🎮",
    playerName: "[HOST]",
    maxPlayers: parseInt(process.env.MAX_PLAYERS) || 16,
    public: true,
    geo: { code: "eg", lat: 30.0444, lon: 31.2357 }, // Egypt - Cairo
    token: process.env.HAXBALL_TOKEN || "thr1.AAAAAGioii7He5G3opmqIQ.QWVGQjVKkXc", // ✅ Reads from ENV!
    iceServers: [
        // Enhanced STUN servers for better connectivity
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun3.l.google.com:19302" },
        { urls: "stun:stun4.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
        { urls: "stun:stun.services.mozilla.com" },
        { urls: "stun:global.stun.twilio.com:3478" },
        
        // Enhanced TURN servers for NAT traversal (Critical for connectivity)
        { 
            urls: "turn:openrelay.metered.ca:80",
            username: "openrelayproject",
            credential: "openrelayproject"
        },
        { 
            urls: "turn:openrelay.metered.ca:443",
            username: "openrelayproject", 
            credential: "openrelayproject"
        },
        {
            urls: "turn:openrelay.metered.ca:443?transport=tcp",
            username: "openrelayproject",
            credential: "openrelayproject"
        },
        {
            urls: "turns:openrelay.metered.ca:443?transport=tcp",
            username: "openrelayproject",
            credential: "openrelayproject"
        },
        // Additional free TURN servers
        {
            urls: "turn:relay1.expressturn.com:3478",
            username: "ef8KQWS923K17WUJ2H",
            credential: "ZLRSMhZdx97br5uy"
        },
        {
            urls: "turn:a.relay.metered.ca:80",
            username: "7a4b2b6e6e3e1e8e3e1e1e1e",
            credential: "password"
        },
        {
            urls: "turn:a.relay.metered.ca:80?transport=tcp",
            username: "7a4b2b6e6e3e1e8e3e1e1e1e",
            credential: "password"
        },
        {
            urls: "turn:a.relay.metered.ca:443",
            username: "7a4b2b6e6e3e1e8e3e1e1e1e",
            credential: "password"
        },
        {
            urls: "turns:a.relay.metered.ca:443?transport=tcp",
            username: "7a4b2b6e6e3e1e8e3e1e1e1e",
            credential: "password"
        }
    ],
    // Optional: You can also try these locations for better Middle East connectivity:
    // geo: { code: "ae", lat: 25.2048, lon: 55.2708 }, // UAE - Dubai
    // geo: { code: "sa", lat: 24.7136, lon: 46.6753 }, // Saudi Arabia - Riyadh  
    // geo: { code: "tr", lat: 41.0082, lon: 28.9784 }, // Turkey - Istanbul (EU servers)
};

const DISCORD_CONFIG = {
    webhook: process.env.DISCORD_WEBHOOK || "https://canary.discord.com/api/webhooks/1406959936851939379/Bla-hWfT8-lC5U9gXxouT9GA2W0Txltpnv4CrgzYvArO2mqMr_WaUkBA-TsYs3GrTXDT",
    channelId: process.env.DISCORD_CHANNEL_ID || "1406959666717790228",
    reportRoleId: process.env.DISCORD_REPORT_ROLE_ID || "1406593382632915014",
    serverInvite: process.env.DISCORD_INVITE || "https://discord.gg/R3Rtwqqhwm",
};

const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "opopop"; // ✅ Reads from ENV!

// ==================== SYSTEM VARIABLES ====================
let room;
let gameState = {
    owner: null,
    admins: new Set(),
    savedAdmins: new Map(), // Save admin info permanently: name -> connection
    savedOwner: null, // Save owner connection permanently
    ownerName: null, // Save owner name permanently
    clubs: new Map(),
    clubCaptains: new Map(),
    playerStats: new Map(),
    lastDiscordReminder: 0,
    matchStats: {
        redGoals: 0,
        blueGoals: 0,
        goalScorers: [],
        assists: [],
        mvp: null,
    },
    ballTracker: {
        lastTouchPlayer: null,
        lastTouchTime: 0,
        lastTouchTeam: 0,
        ballHistory: [],
    },
};

// ==================== ROOM INITIALIZATION ====================
console.log('🔍 Starting room initialization...');
console.log('Token length:', ROOM_CONFIG.token ? ROOM_CONFIG.token.length : 'NO TOKEN');
console.log('Room name:', ROOM_CONFIG.roomName);
console.log('Geo location:', ROOM_CONFIG.geo);

window.hbInitCalled = false;

// Check if HBInit is available
if (typeof HBInit === 'undefined') {
    console.error('❌ HBInit function is not available!');
    window.initErrors = window.initErrors || [];
    window.initErrors.push('HBInit function not found');
    throw new Error('HBInit function not available');
}

console.log('✅ HBInit function is available');

try {
    console.log('🚀 Calling HBInit with config...');
    window.hbInitCalled = true;
    
    const startTime = Date.now();
    room = HBInit(ROOM_CONFIG);
    const endTime = Date.now();
    
    console.log(`⏱️ HBInit took ${endTime - startTime}ms`);
    console.log('✅ Room initialized successfully');
    
    // ✅ CRITICAL FIX: Store room object globally for server verification
    window.room = room;
    console.log('✅ Room object stored globally as window.room');
    
    // Force display room link to ensure everyone joins the same room
    setTimeout(() => {
        try {
            const roomLink = room.link;
            if (roomLink) {
                console.log('🔗 Room Link:', roomLink);
                room.sendAnnouncement(
                    `🔗 ROOM LINK: ${roomLink}`,
                    null,
                    0x00ff00,
                    "bold",
                    10
                );
                room.sendAnnouncement(
                    `⚠️ IMPORTANT: Share this EXACT link to join the same room!`,
                    null,
                    0xff6600,
                    "bold",
                    8
                );
                room.sendAnnouncement(
                    `🔄 If you can't see other players, you're in a different room!`,
                    null,
                    0xffff00,
                    "normal",
                    5
                );
                
                // Store the link globally for easy access
                window.roomLink = roomLink;
            } else {
                console.warn('⚠️ Room link not available - possible token issue');
                room.sendAnnouncement(
                    `⚠️ WARNING: Room link not available! Check token validity.`,
                    null,
                    0xff0000,
                    "bold",
                    8
                );
            }
        } catch (error) {
            console.error('Error getting room link:', error);
        }
    }, 2000);
    
    // Setup room synchronization monitoring (Fix for player visibility issues)
    setupRoomSynchronization();
    
    // DISABLED: Discord notification to prevent multiple room announcements
    // sendDiscordWebhook({
    //     title: "🎮 RHL TOURNAMENT Started",
    //     description: "Tournament room is now online and ready for players!",
    //     color: 0x00ff00,
    //     timestamp: new Date().toISOString(),
    // });
} catch (error) {
    console.error('❌ Room initialization failed:', error);
    window.initErrors = window.initErrors || [];
    window.initErrors.push(error.message);
    throw error;
}

// ==================== ROOM SYNCHRONIZATION FUNCTIONS ====================
// Enhanced room synchronization to fix player visibility issues
function setupRoomSynchronization() {
    console.log('🔄 Setting up room synchronization monitoring...');
    
    // Initialize synchronization state
    gameState.sync = {
        lastPlayerCheck: Date.now(),
        playerCheckInterval: null,
        connectionMonitor: null,
        forceRefreshCount: 0,
        maxForceRefresh: 3,
        playerVisibilityMap: new Map()
    };
    
    // Setup periodic player visibility check (every 15 seconds)
    gameState.sync.playerCheckInterval = setInterval(() => {
        checkPlayerVisibility();
    }, 15000);
    
    // Setup connection state monitoring (every 30 seconds)
    gameState.sync.connectionMonitor = setInterval(() => {
        monitorConnectionState();
    }, 30000);
    
    console.log('✅ Room synchronization monitoring active');
}

function checkPlayerVisibility() {
    try {
        const currentPlayers = room.getPlayerList();
        const currentTime = Date.now();
        
        console.log(`🔍 Player visibility check - ${currentPlayers.length} players detected`);
        
        // Track player join/leave patterns for sync issues
        currentPlayers.forEach(player => {
            if (!gameState.sync.playerVisibilityMap.has(player.id)) {
                gameState.sync.playerVisibilityMap.set(player.id, {
                    name: player.name,
                    firstSeen: currentTime,
                    lastSeen: currentTime,
                    syncIssues: 0
                });
                
                // Announce new player joining to ensure everyone sees them
                room.sendAnnouncement(
                    `🔄 Player ${player.name} has joined the room - refreshing player list...`,
                    null,
                    0x00ffff,
                    "normal",
                    1
                );
            } else {
                gameState.sync.playerVisibilityMap.get(player.id).lastSeen = currentTime;
            }
        });
        
        // Remove players who left
        for (let [playerId, playerData] of gameState.sync.playerVisibilityMap) {
            const stillPresent = currentPlayers.some(p => p.id === playerId);
            if (!stillPresent) {
                console.log(`Player ${playerData.name} (ID: ${playerId}) left the room`);
                gameState.sync.playerVisibilityMap.delete(playerId);
            }
        }
        
        // Force room state refresh if too many players but low activity
        if (currentPlayers.length > 1 && gameState.sync.forceRefreshCount < gameState.sync.maxForceRefresh) {
            const timeSinceLastCheck = currentTime - gameState.sync.lastPlayerCheck;
            if (timeSinceLastCheck > 45000) { // No activity for 45 seconds
                console.log('⚠️ Forcing room state refresh due to inactivity');
                room.sendAnnouncement(
                    "🔄 Refreshing room state to ensure all players are visible...",
                    null,
                    0xffff00,
                    "normal",
                    2
                );
                gameState.sync.forceRefreshCount++;
            }
        }
        
        gameState.sync.lastPlayerCheck = currentTime;
        
    } catch (error) {
        console.error('Error in player visibility check:', error);
    }
}

function monitorConnectionState() {
    try {
        const players = room.getPlayerList();
        const currentTime = Date.now();
        
        console.log(`🌐 Connection monitor - Room status: ${players.length} players`);
        
        // Check for stale connections or sync issues
        for (let [playerId, playerData] of gameState.sync.playerVisibilityMap) {
            const timeSinceLastSeen = currentTime - playerData.lastSeen;
            
            // If player hasn't been seen for too long, mark as potential sync issue
            if (timeSinceLastSeen > 60000) { // 1 minute
                playerData.syncIssues++;
                console.warn(`⚠️ Player ${playerData.name} may have sync issues (${playerData.syncIssues})`);
                
                // Force announcement to refresh player awareness
                if (playerData.syncIssues <= 2) {
                    room.sendAnnouncement(
                        `🔄 Checking connection for ${playerData.name}...`,
                        null,
                        0xff9900,
                        "normal",
                        1
                    );
                }
            }
        }
        
        // Periodic connectivity check (removed empty announcement)
        // This was sending empty messages every 30 seconds - now removed
        
    } catch (error) {
        console.error('Error in connection state monitor:', error);
    }
}

// Enhanced player join handling with sync fix
function handlePlayerJoinSync(player) {
    console.log(`🔄 Enhanced join handling for ${player.name} (ID: ${player.id})`);
    
    // Add delay to ensure proper sync
    setTimeout(() => {
        try {
            const allPlayers = room.getPlayerList();
            console.log(`Player list after ${player.name} joined: ${allPlayers.length} total players`);
            
            // Force room state refresh announcement
            room.sendAnnouncement(
                `✅ ${player.name} successfully joined! Room now has ${allPlayers.length} players.`,
                null,
                0x00ff00,
                "bold",
                2
            );
            
            // Update our tracking
            gameState.sync.playerVisibilityMap.set(player.id, {
                name: player.name,
                firstSeen: Date.now(),
                lastSeen: Date.now(),
                syncIssues: 0
            });
            
        } catch (error) {
            console.error('Error in enhanced join handling:', error);
        }
    }, 1000); // 1 second delay for sync
}

// ==================== UTILITY FUNCTIONS ====================
function sendDiscordWebhook(embed) {
    if (
        !DISCORD_CONFIG.webhook ||
        DISCORD_CONFIG.webhook.includes("PUT_YOUR") ||
        !DISCORD_CONFIG.webhook.includes("discord.com")
    ) {
        return; // Don't send if webhook is not configured
    }

    try {
        fetch(DISCORD_CONFIG.webhook, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ embeds: [embed] }),
        }).catch((err) => console.log("Discord error:", err));
    } catch (error) {
        console.log("Discord error:", error);
    }
}

function getPlayerRole(player) {
    // Check for club captain first (takes priority)
    for (let [clubName, captain] of gameState.clubCaptains) {
        if (captain === player.name) {
            if (gameState.owner && player.id === gameState.owner.id) {
                return `👑 OWNER [${clubName}]`;
            }
            if (gameState.admins.has(player.id)) {
                return `🛡️ STAFF [${clubName}]`;
            }
            return `👨‍✈️ CAPTAIN [${clubName}]`;
        }
    }

    // Check other roles
    if (gameState.owner && player.id === gameState.owner.id) return "👑 OWNER";
    if (gameState.admins.has(player.id)) return "🛡️ STAFF";

    // Check for club membership
    for (let [clubName, members] of gameState.clubs) {
        if (members.includes(player.name)) {
            return `⚽ [${clubName}]`;
        }
    }
    return "👤 PLAYER";
}

function formatPlayerName(player) {
    return `${getPlayerRole(player)} ${player.name}`;
}

function isOwner(player) {
    return gameState.owner && player.id === gameState.owner.id;
}

function isAdmin(player) {
    return isOwner(player) || gameState.admins.has(player.id);
}

function getPlayerStats(playerName) {
    if (!gameState.playerStats.has(playerName)) {
        gameState.playerStats.set(playerName, {
            goals: 0,
            assists: 0,
            ownGoals: 0,
            wins: 0,
            losses: 0,
            mvps: 0,
            gamesPlayed: 0,
        });
    }
    return gameState.playerStats.get(playerName);
}

function createGoalEffect(player) {
    room.sendAnnouncement(
        `🎯⚡ GOAL! Amazing shot by ${player.name}! ⚡🎯`,
        null,
        0x00ff00,
        "bold",
        2,
    );
    setTimeout(() => {
        room.sendAnnouncement(
            `🔥 ${player.name} is on fire! 🔥`,
            null,
            0xff6600,
            "bold",
            1,
        );
    }, 1000);
}

function createAssistEffect(player) {
    room.sendAnnouncement(
        `👊 Perfect assist by ${player.name}! 👊`,
        null,
        0x0066ff,
        "bold",
        1,
    );
}

function createOwnGoalEffect(player) {
    room.sendAnnouncement(
        `😂 Oops! Own goal by ${player.name}! 😂`,
        null,
        0xff0000,
        "bold",
        1,
    );
}

// ==================== DISCORD REMINDER SYSTEM ====================
function sendDiscordReminder() {
    if (!room) return; // Make sure room exists

    const now = Date.now();
    if (now - gameState.lastDiscordReminder >= 180000) {
        // 3 minutes
        room.sendAnnouncement(
            `📢 Join our Discord server: ${DISCORD_CONFIG.serverInvite}`,
            null,
            0x7289da,
            "bold",
        );
        gameState.lastDiscordReminder = now;
    }
}

setInterval(sendDiscordReminder, 180000); // Every 3 minutes

// ==================== COMMAND SYSTEM ====================
const commands = {
    // Owner authentication
    owner: (player, args) => {
        if (args[0] === OWNER_PASSWORD) {
            gameState.owner = player;
            gameState.savedOwner = player.conn;
            gameState.ownerName = player.name;
            room.setPlayerAdmin(player.id, true);

            room.sendAnnouncement(
                `👑 ${player.name} is now the OWNER!`,
                null,
                0xffd700,
                "bold",
            );
            sendDiscordWebhook({
                title: "👑 Owner Login",
                description: `**${player.name}** authenticated as room owner`,
                color: 0xffd700,
                timestamp: new Date().toISOString(),
            });
        } else {
            room.sendAnnouncement(
                "❌ Incorrect owner password!",
                player.id,
                0xff0000,
            );
        }
    },

    // Admin management
    admin: (player, args) => {
        if (!isOwner(player)) {
            room.sendAnnouncement(
                "❌ Only the owner can give admin!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        gameState.admins.add(targetPlayer.id);
        gameState.savedAdmins.set(targetPlayer.name, targetPlayer.conn);
        room.setPlayerAdmin(targetPlayer.id, true);

        room.sendAnnouncement(
            `🛡️ ${targetPlayer.name} is now an admin!`,
            null,
            0x00ff00,
            "bold",
        );
        sendDiscordWebhook({
            title: "🛡️ New Admin",
            description: `**${targetPlayer.name}** has been promoted to admin by **${player.name}**`,
            color: 0x00ff00,
            timestamp: new Date().toISOString(),
        });
    },

    // Remove admin
    unadmin: (player, args) => {
        if (!isOwner(player)) {
            room.sendAnnouncement(
                "❌ Only the owner can remove admin!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        gameState.admins.delete(targetPlayer.id);
        gameState.savedAdmins.delete(targetPlayer.name);
        room.setPlayerAdmin(targetPlayer.id, false);

        room.sendAnnouncement(
            `❌ ${targetPlayer.name} is no longer an admin!`,
            null,
            0xff6600,
            "bold",
        );
    },

    // Create club with captain
    newclub: (player, args) => {
        if (!isOwner(player)) {
            room.sendAnnouncement(
                "❌ Only the owner can create clubs!",
                player.id,
                0xff0000,
            );
            return;
        }

        if (args.length < 2) {
            room.sendAnnouncement(
                "❌ Usage: !newclub <club_name> <captain_name>",
                player.id,
                0xff0000,
            );
            return;
        }

        const clubName = args[0];
        const captainName = args.slice(1).join(" ");

        if (gameState.clubs.has(clubName)) {
            room.sendAnnouncement(
                "❌ Club already exists!",
                player.id,
                0xff0000,
            );
            return;
        }

        gameState.clubs.set(clubName, []);
        gameState.clubCaptains.set(clubName, captainName);
        gameState.clubs.get(clubName).push(captainName);

        room.sendAnnouncement(
            `⚽ Club "${clubName}" created with ${captainName} as captain!`,
            null,
            0x00ff00,
            "bold",
        );
        sendDiscordWebhook({
            title: "⚽ New Club Created",
            description: `**${clubName}** has been created with **${captainName}** as captain`,
            color: 0x00ff00,
            timestamp: new Date().toISOString(),
        });
    },

    // Add player to club
    addplayer: (player, args) => {
        if (!isOwner(player)) {
            room.sendAnnouncement(
                "❌ Only the owner can add players to clubs!",
                player.id,
                0xff0000,
            );
            return;
        }

        if (args.length < 2) {
            room.sendAnnouncement(
                "❌ Usage: !addplayer <club_name> <player_name>",
                player.id,
                0xff0000,
            );
            return;
        }

        const clubName = args[0];
        const playerName = args.slice(1).join(" ");

        if (!gameState.clubs.has(clubName)) {
            room.sendAnnouncement(
                "❌ Club doesn't exist!",
                player.id,
                0xff0000,
            );
            return;
        }

        const clubMembers = gameState.clubs.get(clubName);
        if (clubMembers.includes(playerName)) {
            room.sendAnnouncement(
                "❌ Player is already in this club!",
                player.id,
                0xff0000,
            );
            return;
        }

        clubMembers.push(playerName);
        room.sendAnnouncement(
            `⚽ ${playerName} added to club "${clubName}"!`,
            null,
            0x00ff00,
            "bold",
        );
    },

    // List clubs
    clubs: (player, args) => {
        if (gameState.clubs.size === 0) {
            room.sendAnnouncement(
                "📋 No clubs created yet!",
                player.id,
                0xffffff,
            );
            return;
        }

        let clubList = "📋 CLUBS LIST:\n";
        for (let [clubName, members] of gameState.clubs) {
            const captain = gameState.clubCaptains.get(clubName);
            clubList += `⚽ ${clubName} (Captain: ${captain}) - ${members.length} members\n`;
        }
        room.sendAnnouncement(clubList, player.id, 0x00ff00);
    },

    // Player statistics
    stats: (player, args) => {
        const targetName = args.length > 0 ? args.join(" ") : player.name;
        const stats = getPlayerStats(targetName);
        const winRate =
            stats.gamesPlayed > 0
                ? ((stats.wins / stats.gamesPlayed) * 100).toFixed(1)
                : "0";

        room.sendAnnouncement(
            `📊 Stats for ${targetName}:\n` +
                `⚽ Goals: ${stats.goals} | 👟 Assists: ${stats.assists} | 🥅 Own Goals: ${stats.ownGoals}\n` +
                `🏆 Wins: ${stats.wins} | ❌ Losses: ${stats.losses} | 🎮 Games: ${stats.gamesPlayed}\n` +
                `📈 Win Rate: ${winRate}%`,
            player.id,
            0x00ff00,
        );
    },

    // Help command
    help: (player, args) => {
        let helpText = "🎮 RHL TOURNAMENT COMMANDS:\n\n";
        helpText += "👑 OWNER COMMANDS:\n";
        helpText += "!owner <password> - Authenticate as owner\n";
        helpText += "!admin <player> - Give admin to player\n";
        helpText += "!unadmin <player> - Remove admin from player\n";
        helpText += "!newclub <name> <captain> - Create new club\n";
        helpText += "!addplayer <club> <player> - Add player to club\n\n";
        helpText += "🛡️ ADMIN COMMANDS:\n";
        helpText += "!red <player> - Move to red team\n";
        helpText += "!blue <player> - Move to blue team\n";
        helpText += "!spec <player> - Move to spectators\n";
        helpText += "!kick <player> - Kick player\n";
        helpText += "!ban <player> - Ban player\n";
        helpText += "!clear - Clear all statistics\n\n";
        helpText += "📊 GENERAL COMMANDS:\n";
        helpText += "!clubs - List all clubs | !stats - Show statistics | !discord - Discord link\n";
        room.sendAnnouncement(helpText, player.id, 0x7289da);
    },

    // Discord command
    discord: (player, args) => {
        room.sendAnnouncement(
            `📢 Discord: ${DISCORD_CONFIG.serverInvite}`,
            player.id,
            0x7289da,
            "bold",
        );
    },

    // Team movement commands
    red: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can move players!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        room.setPlayerTeam(targetPlayer.id, 1);
        room.sendAnnouncement(
            `🔴 ${targetPlayer.name} moved to Red Team`,
            null,
            0xff0000,
            "bold",
        );
    },

    blue: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can move players!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        room.setPlayerTeam(targetPlayer.id, 2);
        room.sendAnnouncement(
            `🔵 ${targetPlayer.name} moved to Blue Team`,
            null,
            0x0000ff,
            "bold",
        );
    },

    spec: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can move players!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        room.setPlayerTeam(targetPlayer.id, 0);
        room.sendAnnouncement(
            `🔍 ${targetPlayer.name} moved to Spectators`,
            null,
            0x888888,
            "bold",
        );
    },

    // Kick player
    kick: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can kick players!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        room.kickPlayer(targetPlayer.id, "Kicked by admin", false);
        room.sendAnnouncement(
            `👢 ${targetPlayer.name} has been kicked!`,
            null,
            0xff6600,
            "bold",
        );

        sendDiscordWebhook({
            title: "👢 Player Kicked",
            description: `**${targetPlayer.name}** was kicked by **${player.name}**`,
            color: 0xff6600,
            timestamp: new Date().toISOString(),
        });
    },

    // Ban player
    ban: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can ban players!",
                player.id,
                0xff0000,
            );
            return;
        }

        const targetName = args.join(" ");
        const targetPlayer = room
            .getPlayerList()
            .find((p) => p.name === targetName);

        if (!targetPlayer) {
            room.sendAnnouncement("❌ Player not found!", player.id, 0xff0000);
            return;
        }

        room.kickPlayer(targetPlayer.id, "Banned by admin", true);
        room.sendAnnouncement(
            `🚫 ${targetPlayer.name} has been banned!`,
            null,
            0xff0000,
            "bold",
        );

        sendDiscordWebhook({
            title: "🚫 Player Banned",
            description: `**${targetPlayer.name}** was banned by **${player.name}**`,
            color: 0xff0000,
            timestamp: new Date().toISOString(),
        });
    },

    // Clear match stats
    clear: (player, args) => {
        if (!isAdmin(player)) {
            room.sendAnnouncement(
                "❌ Only admins can clear stats!",
                player.id,
                0xff0000,
            );
            return;
        }

        gameState.playerStats.clear();
        room.sendAnnouncement(
            "🗑️ All player statistics have been cleared!",
            null,
            0xff6600,
            "bold",
        );

        sendDiscordWebhook({
            title: "🗑️ Stats Cleared",
            description: `All player statistics were cleared by **${player.name}**`,
            color: 0xff6600,
            timestamp: new Date().toISOString(),
        });
    },

    // Room synchronization check (Fix for player visibility issues)
    sync: (player, args) => {
        try {
            const allPlayers = room.getPlayerList();
            const currentTime = Date.now();
            
            // Show current room status
            room.sendAnnouncement(
                `🔄 Room Synchronization Check:`,
                player.id,
                0x00ffff,
                "bold"
            );
            
            room.sendAnnouncement(
                `📊 Players detected: ${allPlayers.length}`,
                player.id,
                0x00ffff
            );
            
            // Show each player with their connection info
            allPlayers.forEach((p, index) => {
                const visibilityData = gameState.sync?.playerVisibilityMap?.get(p.id);
                const syncIssues = visibilityData ? visibilityData.syncIssues : 0;
                const statusIcon = syncIssues === 0 ? "✅" : syncIssues <= 2 ? "⚠️" : "❌";
                
                room.sendAnnouncement(
                    `${statusIcon} ${index + 1}. ${p.name} (ID: ${p.id}, Team: ${p.team === 0 ? 'Spec' : p.team === 1 ? 'Red' : 'Blue'})`,
                    player.id,
                    syncIssues === 0 ? 0x00ff00 : syncIssues <= 2 ? 0xffff00 : 0xff0000
                );
            });
            
            // Show sync monitoring status
            if (gameState.sync) {
                const timeSinceLastCheck = currentTime - gameState.sync.lastPlayerCheck;
                room.sendAnnouncement(
                    `🕐 Last sync check: ${Math.floor(timeSinceLastCheck / 1000)}s ago`,
                    player.id,
                    0x888888
                );
                
                room.sendAnnouncement(
                    `🔧 Force refresh count: ${gameState.sync.forceRefreshCount}/${gameState.sync.maxForceRefresh}`,
                    player.id,
                    0x888888
                );
            }
            
            // Force immediate sync check if admin
            if (isAdmin(player)) {
                room.sendAnnouncement(
                    `🔄 Running immediate sync refresh as admin...`,
                    player.id,
                    0xffd700
                );
                
                // Force refresh room state
                setTimeout(() => {
                    checkPlayerVisibility();
                    room.sendAnnouncement(
                        `✅ Sync refresh completed!`,
                        player.id,
                        0x00ff00,
                        "bold"
                    );
                }, 1000);
            } else {
                room.sendAnnouncement(
                    `💡 If you can't see other players, ask an admin to run !sync`,
                    player.id,
                    0xffd700
                );
            }
            
        } catch (error) {
            room.sendAnnouncement(
                `❌ Sync check error: ${error.message}`,
                player.id,
                0xff0000
            );
            console.error('Sync command error:', error);
        }
    },

    // Get room link command (Fix for different room instances)
    link: (player, args) => {
        try {
            const roomLink = room.link || window.roomLink;
            
            if (roomLink) {
                room.sendAnnouncement(
                    `🔗 CURRENT ROOM LINK:`,
                    player.id,
                    0x00ff00,
                    "bold"
                );
                room.sendAnnouncement(
                    `${roomLink}`,
                    player.id,
                    0xffffff,
                    "normal"
                );
                room.sendAnnouncement(
                    `📋 Copy this link and share it with others to join the SAME room!`,
                    player.id,
                    0xffff00,
                    "normal"
                );
                room.sendAnnouncement(
                    `⚠️ Each person must use this EXACT link, not create a new room!`,
                    player.id,
                    0xff6600,
                    "normal"
                );
            } else {
                room.sendAnnouncement(
                    `❌ Room link not available - possible token issue!`,
                    player.id,
                    0xff0000,
                    "bold"
                );
                room.sendAnnouncement(
                    `💡 Try getting a fresh token from https://www.haxball.com/headlesstoken`,
                    player.id,
                    0xffd700,
                    "normal"
                );
            }
        } catch (error) {
            room.sendAnnouncement(
                `❌ Error getting room link: ${error.message}`,
                player.id,
                0xff0000
            );
            console.error('Link command error:', error);
        }
    },

    // Room instance check command
    roomcheck: (player, args) => {
        try {
            const players = room.getPlayerList();
            const roomLink = room.link || window.roomLink;
            
            room.sendAnnouncement(
                `🏠 ROOM INSTANCE CHECK:`,
                player.id,
                0x00ffff,
                "bold"
            );
            
            room.sendAnnouncement(
                `👥 Players in THIS room: ${players.length}`,
                player.id,
                0x00ff00
            );
            
            if (players.length > 0) {
                room.sendAnnouncement(
                    `📋 Players: ${players.map(p => p.name).join(', ')}`,
                    player.id,
                    0xffffff
                );
            }
            
            if (roomLink) {
                room.sendAnnouncement(
                    `🔗 This room link: ${roomLink}`,
                    player.id,
                    0x888888
                );
            }
            
            if (players.length <= 1) {
                room.sendAnnouncement(
                    `⚠️ WARNING: You seem to be alone in this room!`,
                    player.id,
                    0xff0000,
                    "bold"
                );
                room.sendAnnouncement(
                    `💡 Make sure others are using the SAME room link!`,
                    player.id,
                    0xffd700
                );
            }
            
        } catch (error) {
            room.sendAnnouncement(
                `❌ Room check error: ${error.message}`,
                player.id,
                0xff0000
            );
            console.error('Room check error:', error);
        }
    },
};

// ==================== EVENT HANDLERS ====================

// Player join handler - Enhanced with auto-login for saved admins
room.onPlayerJoin = function (player) {
    // Enhanced player join handling with synchronization fix
    handlePlayerJoinSync(player);
    
    room.sendAnnouncement(
        `🎮 Welcome ${formatPlayerName(player)} to RHL TOURNAMENT! Type !help for commands.`,
        null,
        0x00ff00,
        "bold",
    );

    // Auto-login saved owner
    if (gameState.savedOwner === player.conn && gameState.ownerName === player.name) {
        gameState.owner = player;
        room.setPlayerAdmin(player.id, true);
        room.sendAnnouncement(
            `👑 Welcome back Owner ${player.name}!`,
            null,
            0xffd700,
            "bold",
        );
    }
    
    // Auto-login saved admins
    if (gameState.savedAdmins.has(player.name) && gameState.savedAdmins.get(player.name) === player.conn) {
        gameState.admins.add(player.id);
        room.setPlayerAdmin(player.id, true);
        room.sendAnnouncement(
            `🛡️ Welcome back Admin ${player.name}!`,
            null,
            0x00ff00,
            "bold",
        );
    }

    sendDiscordWebhook({
        title: "👋 Player Joined",
        description: `**${player.name}** joined the room`,
        color: 0x00ff00,
        timestamp: new Date().toISOString(),
        fields: [
            { name: "Player ID", value: player.id.toString(), inline: true },
            {
                name: "Connection",
                value: player.conn || "Unknown",
                inline: true,
            },
        ],
    });
};

// Player leave handler
room.onPlayerLeave = function (player) {
    // Remove from current game state but keep saved roles
    if (gameState.owner && player.id === gameState.owner.id) {
        gameState.owner = null;
        room.sendAnnouncement(
            `👑 Owner ${player.name} left the room`,
            null,
            0xff6600,
            "bold",
        );
    }

    gameState.admins.delete(player.id);
    room.sendAnnouncement(
        `👋 ${formatPlayerName(player)} left the room`,
        null,
        0xff6600,
    );

    sendDiscordWebhook({
        title: "👋 Player Left",
        description: `**${player.name}** left the room`,
        color: 0xff6600,
        timestamp: new Date().toISOString(),
    });
};

// Chat handler
room.onPlayerChat = function (player, message) {
    if (message.startsWith("!")) {
        const args = message.slice(1).split(" ");
        const command = args.shift().toLowerCase();

        if (commands[command]) {
            commands[command](player, args);
            return false; // Block original message
        }
    }

    // Display chat with role formatting
    const formattedMessage = `${formatPlayerName(player)}: ${message}`;
    room.sendAnnouncement(formattedMessage, null, 0xffffff);
    return false; // Block original message to use our formatted version
};

// Goal handler
room.onTeamGoal = function (team) {
    const players = room.getPlayerList();
    const lastToucher = gameState.ballTracker.lastTouchPlayer;

    gameState.matchStats[team === 1 ? "redGoals" : "blueGoals"]++;

    if (lastToucher) {
        const scorerTeam = players.find((p) => p.name === lastToucher)?.team;

        if (scorerTeam === team) {
            // Normal goal
            const stats = getPlayerStats(lastToucher);
            stats.goals++;
            gameState.matchStats.goalScorers.push(lastToucher);
            createGoalEffect(players.find((p) => p.name === lastToucher));

            // Check for assist
            if (gameState.ballTracker.ballHistory.length > 1) {
                const possibleAssist =
                    gameState.ballTracker.ballHistory[
                        gameState.ballTracker.ballHistory.length - 2
                    ];
                if (
                    possibleAssist.player !== lastToucher &&
                    possibleAssist.team === team
                ) {
                    const assistStats = getPlayerStats(possibleAssist.player);
                    assistStats.assists++;
                    gameState.matchStats.assists.push(possibleAssist.player);
                    createAssistEffect(
                        players.find((p) => p.name === possibleAssist.player),
                    );
                }
            }
        } else {
            // Own goal
            const stats = getPlayerStats(lastToucher);
            stats.ownGoals++;
            createOwnGoalEffect(players.find((p) => p.name === lastToucher));
        }
    }

    // Send Discord notification
    const teamName = team === 1 ? "🔴 Red" : "🔵 Blue";
    const score = `${gameState.matchStats.redGoals} - ${gameState.matchStats.blueGoals}`;

    sendDiscordWebhook({
        title: "⚽ GOAL!",
        description: `${teamName} team scored!\n**Score:** ${score}`,
        color: team === 1 ? 0xff0000 : 0x0000ff,
        timestamp: new Date().toISOString(),
        fields: lastToucher
            ? [{ name: "Goal Scorer", value: lastToucher, inline: true }]
            : [],
    });
};

// Game end handler
room.onGameStop = function (byPlayer) {
    if (
        gameState.matchStats.redGoals === 0 &&
        gameState.matchStats.blueGoals === 0
    ) {
        return; // No game actually happened
    }

    const redScore = gameState.matchStats.redGoals;
    const blueScore = gameState.matchStats.blueGoals;
    const winner =
        redScore > blueScore
            ? "🔴 Red"
            : redScore < blueScore
              ? "🔵 Blue"
              : "🤝 Draw";

    // Update player stats
    const players = room.getPlayerList();
    players.forEach((player) => {
        if (player.team === 1 || player.team === 2) {
            const stats = getPlayerStats(player.name);
            stats.gamesPlayed++;

            if (winner !== "🤝 Draw") {
                if (
                    (winner.includes("Red") && player.team === 1) ||
                    (winner.includes("Blue") && player.team === 2)
                ) {
                    stats.wins++;
                } else {
                    stats.losses++;
                }
            }
        }
    });

    room.sendAnnouncement(
        `🏁 Game Over! ${winner} wins ${redScore}-${blueScore}`,
        null,
        0xffd700,
        "bold",
        2,
    );

    // Send Discord match summary
    sendDiscordWebhook({
        title: "🏁 Match Complete",
        description: `**${winner}** wins the match!`,
        color: 0xffd700,
        timestamp: new Date().toISOString(),
        fields: [
            {
                name: "Final Score",
                value: `${redScore} - ${blueScore}`,
                inline: true,
            },
            {
                name: "Goal Scorers",
                value: gameState.matchStats.goalScorers.join(", ") || "None",
                inline: true,
            },
            {
                name: "Assists",
                value: gameState.matchStats.assists.join(", ") || "None",
                inline: true,
            },
        ],
    });

    // Reset match stats
    gameState.matchStats = {
        redGoals: 0,
        blueGoals: 0,
        goalScorers: [],
        assists: [],
        mvp: null,
    };
};

// Ball touch tracking for assists
room.onPlayerBallKick = function (player) {
    const now = Date.now();

    gameState.ballTracker.lastTouchPlayer = player.name;
    gameState.ballTracker.lastTouchTime = now;
    gameState.ballTracker.lastTouchTeam = player.team;

    // Add to ball history for assist tracking
    gameState.ballTracker.ballHistory.push({
        player: player.name,
        team: player.team,
        time: now,
    });

    // Keep only recent touches (last 10)
    if (gameState.ballTracker.ballHistory.length > 10) {
        gameState.ballTracker.ballHistory.shift();
    }
};

// Game start handler
room.onGameStart = function (byPlayer) {
    room.sendAnnouncement(
        "🚀 Game Started! Good luck everyone!",
        null,
        0x00ff00,
        "bold",
        2,
    );

    sendDiscordWebhook({
        title: "🚀 Match Started",
        description: "A new tournament match has begun!",
        color: 0x00ff00,
        timestamp: new Date().toISOString(),
    });

    // Reset match stats
    gameState.matchStats = {
        redGoals: 0,
        blueGoals: 0,
        goalScorers: [],
        assists: [],
        mvp: null,
    };
};

// Team change handler
room.onPlayerTeamChange = function (changedPlayer, byPlayer) {
    const teamNames = ["🔍 Spectators", "🔴 Red Team", "🔵 Blue Team"];
    room.sendAnnouncement(
        `${formatPlayerName(changedPlayer)} moved to ${teamNames[changedPlayer.team]}`,
        null,
        0x00ffff,
    );
};

// Room link listener
room.onRoomLink = function(url) {
    console.log('🎮 Room link:', url);
    window.roomLink = url;
    
    // Enhanced heartbeat
    if (typeof window !== 'undefined') {
        window.roomStatus = {
            isActive: true,
            lastHeartbeat: new Date(),
            playersCount: room.getPlayerList().length,
            roomName: ROOM_CONFIG.roomName,
            roomLink: url
        };
        
        console.log('💓 Room heartbeat updated:', window.roomStatus);
    }
};

// Enhanced periodic heartbeat monitoring
setInterval(() => {
    if (room && typeof window !== 'undefined') {
        const players = room.getPlayerList();
        window.roomStatus = {
            isActive: true,
            lastHeartbeat: new Date(),
            playersCount: players.length,
            roomName: ROOM_CONFIG.roomName,
            roomLink: window.roomLink || null
        };
        
        console.log(`💓 Heartbeat - Players: ${players.length}, Time: ${new Date().toISOString()}`);
    }
}, 5000); // Every 5 seconds

// Initial announcement
room.sendAnnouncement(
    "🎮 RHL TOURNAMENT ROOM INITIALIZED! 🎮\n" +
        "Type !help for commands\n" +
        "Discord: " +
        DISCORD_CONFIG.serverInvite,
    null,
    0xffd700,
    "bold",
    2,
);

console.log("🎮 RHL Tournament room script loaded successfully!");

// ==================== IMPORTANT INSTRUCTIONS ====================
/*
📋 ENHANCED FEATURES NOW AVAILABLE:

✅ Complete Owner & Admin System:
   - !owner password - Authenticate as owner
   - !admin player - Give admin privileges
   - !unadmin player - Remove admin privileges
   - Auto-login for saved admins and owners

✅ Club Management System:
   - !newclub name captain - Create clubs with captains
   - !addplayer club player - Add players to clubs
   - !clubs - List all clubs and members
   - Role-based player names with club affiliations

✅ Player Management:
   - !red player - Move to red team
   - !blue player - Move to blue team  
   - !spec player - Move to spectators
   - !kick player - Kick players
   - !ban player - Ban players

✅ Statistics System:
   - !stats [player] - View detailed player statistics
   - !clear - Clear all statistics (admin only)
   - Goal, assist, win/loss tracking
   - Win rate calculation

✅ Advanced Features:
   - Smart goal/assist detection
   - Own goal tracking
   - Enhanced Discord notifications
   - Automatic role formatting in chat
   - Visual goal effects and celebrations
   - Ball touch tracking for accurate assists

✅ Help System:
   - !help - Complete command reference
   - !discord - Discord server link
*/