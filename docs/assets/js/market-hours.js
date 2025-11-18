// Market Hours Checker - US Stock Market (NYSE/NASDAQ)
// Trading hours: Monday-Friday, 9:30 AM - 4:00 PM ET
// Auto-initializes when loaded

(function() {
    'use strict';
    
    function isMarketOpen() {
        const now = new Date();
        
        // Convert to Eastern Time (ET)
        const etTimeString = now.toLocaleString('en-US', { 
            timeZone: 'America/New_York',
            hour12: false,
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        
        // Parse day and time
        const parts = etTimeString.split(', ');
        const dayOfWeek = parts[0]; // Mon, Tue, Wed, Thu, Fri, Sat, Sun
        const timeParts = parts[1].split(':');
        const hour = parseInt(timeParts[0]);
        const minute = parseInt(timeParts[1]);
        
        // Check if weekend
        if (dayOfWeek === 'Sat' || dayOfWeek === 'Sun') {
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
                message: '🔴 Market is Closed - Trading Disabled',
                color: '#ef4444'
            };
        }
    }
    
    function displayMarketStatus(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        const status = getMarketStatusMessage();
        
        // Create or update market status banner
        let banner = document.getElementById('marketStatusBanner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'marketStatusBanner';
            container.insertBefore(banner, container.firstChild);
        }
        
        banner.style.cssText = `
            padding: 0.75rem 1rem;
            margin-bottom: 1.5rem;
            border-radius: 8px;
            text-align: center;
            font-weight: 600;
            font-size: 0.95rem;
            border: 2px solid ${status.color};
            background: ${status.isOpen ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.15)'};
            color: ${status.color};
        `;
        banner.textContent = status.message;
        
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
                button.title = 'Trading disabled - Market is closed';
            } else {
                button.disabled = false;
                button.style.opacity = '1';
                button.style.cursor = 'pointer';
                button.title = '';
            }
        });
    }
    
    // Auto-initialize when DOM is ready
    document.addEventListener('DOMContentLoaded', function() {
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
    });
})();
