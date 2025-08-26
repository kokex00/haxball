#!/usr/bin/env node

// مشغل خادم Haxball مع إعادة تشغيل تلقائية
const { spawn } = require('child_process');
const path = require('path');

console.log('🎮 Starting RHL Tournament Server with auto-restart...');

function startServer() {
    console.log('🚀 Launching server...');
    
    const server = spawn('node', ['server.js'], {
        stdio: 'inherit',
        cwd: __dirname
    });
    
    server.on('close', (code) => {
        console.log(`❌ Server exited with code ${code}`);
        console.log('🔄 Restarting in 5 seconds...');
        setTimeout(startServer, 5000);
    });
    
    server.on('error', (error) => {
        console.error('❌ Failed to start server:', error.message);
        console.log('🔄 Retrying in 10 seconds...');
        setTimeout(startServer, 10000);
    });
    
    // Keep-alive ping every 5 minutes
    setInterval(() => {
        const http = require('http');
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: '/health',
            timeout: 5000
        };
        
        const req = http.request(options, (res) => {
            console.log(`✅ Keep-alive ping: ${res.statusCode}`);
        });
        
        req.on('error', () => {
            console.log('⚠️ Keep-alive ping failed');
        });
        
        req.on('timeout', () => {
            console.log('⚠️ Keep-alive ping timeout');
            req.destroy();
        });
        
        req.end();
    }, 300000); // 5 minutes
}

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Received termination signal...');
    process.exit(0);
});

// Start the server
startServer();