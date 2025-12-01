// Market Hours Checker - US Stock Market (NYSE/NASDAQ)
// Trading hours: Monday-Friday, 9:30 AM - 4:00 PM ET
// Auto-initializes when loaded

(function() {
    'use strict';
    
    function isMarketOpen() {
        const now = new Date();
        
        // Get current time in ET timezone as a string to parse
        const etTimeString = now.toLocaleString('en-US', { 
            timeZone: 'America/New_York',
            hour12: false,
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        // Parse the string (format: "Mon, 14:30" or similar)
        const dayMatch = etTimeString.match(/^(\w{3})/);
        const timeMatch = etTimeString.match(/(\d{1,2}):(\d{2})/);
        
        if (!dayMatch || !timeMatch) {
            return false;  // Safer to disable trading if we can't parse time
        }
        
        const dayOfWeekStr = dayMatch[1];
        const hour = parseInt(timeMatch[1]);
        const minute = parseInt(timeMatch[2]);
        
        // Check if weekend
        if (dayOfWeekStr === 'Sat' || dayOfWeekStr === 'Sun') {
            return false;
        }
        
        // Convert time to minutes since midnight for easier comparison
        const currentMinutes = hour * 60 + minute;
        const marketOpenMinutes = 9 * 60 + 30;  // 9:30 AM
        const marketCloseMinutes = 16 * 60;      // 4:00 PM
        
        // Market is open Monday-Friday, 9:30 AM - 4:00 PM ET
        return currentMinutes >= marketOpenMinutes && currentMinutes < marketCloseMinutes;
    }
    
    function getMarketStatusMessage() {
        if (isMarketOpen()) {
            return {
                isOpen: true,
                message: '🟢 Market is Open',
                color: '#10b981'
            };
        } else {
            return {
                isOpen: false,
                message: '🔴 Market is Closed',
                color: '#ef4444'
            };
        }
    }
    
    function displayMarketStatus(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        const status = getMarketStatusMessage();
        
        // Only show banner when market is CLOSED
        let banner = document.getElementById('marketStatusBanner');
        
        if (status.isOpen) {
            // Market is open - remove banner if it exists
            if (banner) {
                banner.remove();
            }
        } else {
            // Market is closed - show banner
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'marketStatusBanner';
                container.appendChild(banner);
            }
            
            banner.style.cssText = `
                padding: 0.75rem 1rem;
                margin-bottom: 1.5rem;
                border-radius: 8px;
                text-align: center;
                font-weight: 600;
                font-size: 0.95rem;
                border: 2px solid ${status.color};
                background: rgba(239, 68, 68, 0.15);
                color: ${status.color};
            `;
            banner.textContent = status.message;
        }
        
        return status.isOpen;
    }
    
    function disableButtonsWhenMarketClosed(selector) {
        const marketOpen = isMarketOpen();
        
        // Find all trading buttons
        const buttons = document.querySelectorAll(selector);
        
        buttons.forEach(button => {
            if (!marketOpen) {
                button.disabled = true;
                button.style.opacity = '0.5';
                button.style.cursor = 'not-allowed';
                button.style.pointerEvents = 'none';
                button.title = 'Trading disabled - Market is closed';
            } else {
                button.disabled = false;
                button.style.opacity = '1';
                button.style.cursor = 'pointer';
                button.style.pointerEvents = 'auto';
                button.title = '';
            }
        });
    }
    
    // Auto-initialize when DOM is ready
    function initialize() {
        // Check if we're on a page with market status container
        const container = document.getElementById('marketStatusContainer');
        if (!container) return;
        
        // Determine button selector based on page
        let buttonSelector = '.confirm-btn'; // Default for recommendation page
        if (document.querySelector('.close-position-btn')) {
            buttonSelector = '.close-position-btn'; // Trade history page
        }
        
        // Initial update
        displayMarketStatus('marketStatusContainer');
        disableButtonsWhenMarketClosed(buttonSelector);
        
        // Set up mutation observer to check for dynamically added buttons
        const observer = new MutationObserver(function() {
            disableButtonsWhenMarketClosed(buttonSelector);
        });
        
        // Watch for changes in the document
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
        
        // Update every minute
        setInterval(() => {
            displayMarketStatus('marketStatusContainer');
            disableButtonsWhenMarketClosed(buttonSelector);
        }, 60000); // 60 seconds
    }
    
    // Run when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        // DOM already loaded
        initialize();
    }
})();
