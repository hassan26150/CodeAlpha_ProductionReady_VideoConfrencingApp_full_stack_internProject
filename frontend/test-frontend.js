const puppeteer = require('puppeteer');

(async () => {
    console.log('Starting puppeteer test...');
    const browser = await puppeteer.launch({ headless: 'new' });
    const page = await browser.newPage();
    
    // Log console messages
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.toString()));
    
    // 1. Go to register
    console.log('Navigating to register.html...');
    await page.goto('http://localhost:5500/register.html');
    
    await page.type('#name', 'Test User');
    await page.type('#username', 'testuser_' + Date.now());
    await page.type('#email', 'test_' + Date.now() + '@example.com');
    await page.type('#password', 'password123');
    
    console.log('Submitting register form...');
    await Promise.all([
        page.waitForNavigation(),
        page.click('#submit-btn')
    ]);
    
    console.log('On page:', page.url());
    
    // 2. Create room
    console.log('Creating room...');
    page.on('dialog', async dialog => {
        console.log('Dialog appeared:', dialog.message());
        await dialog.accept('Puppeteer Room');
    });
    
    await Promise.all([
        page.waitForNavigation(),
        page.evaluate(() => createRoom())
    ]);
    
    console.log('On page:', page.url());
    
    // 3. Monitor for 3 seconds to see if it redirects or crashes
    console.log('Waiting 3 seconds on room.html...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    console.log('Final page URL:', page.url());
    
    const display = await page.evaluate(() => {
        const grid = document.getElementById('video-grid');
        return grid ? grid.innerHTML : 'No grid found';
    });
    
    console.log('Video Grid HTML:', display);
    
    await browser.close();
})();
