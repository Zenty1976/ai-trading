// Navigation toggle functionality
document.addEventListener('DOMContentLoaded', function() {
    const sectionLabels = document.querySelectorAll('.nav-section-label');
    const sectionLinks = document.querySelectorAll('.nav-section-links');
    
    // Determine which section should be active based on current page
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    // Detect if current page is a Real Trading page
    // Real Trading pages: start with "real-trading", or are recommendation/trade-history pages
    const isRealTradingPage = currentPage.startsWith('real-trading') || 
                              currentPage === 'recommendation.html' || 
                              currentPage === 'trade-history.html';
    
    // Default to Real Trading if on a Real Trading page, otherwise Training
    let activeSection = isRealTradingPage ? 'real-trading' : 'training';
    
    // Set initial active states
    sectionLabels.forEach(label => {
        const section = label.getAttribute('data-section');
        if (section === activeSection) {
            label.classList.add('active');
        }
    });
    
    sectionLinks.forEach(links => {
        const section = links.getAttribute('data-section');
        if (section === activeSection) {
            links.classList.add('active');
        }
    });
    
    // Add click handlers to section buttons
    sectionLabels.forEach(label => {
        label.addEventListener('click', function(e) {
            e.preventDefault();
            const targetSection = this.getAttribute('data-section');
            
            // Remove active from all labels and links
            sectionLabels.forEach(l => l.classList.remove('active'));
            sectionLinks.forEach(l => l.classList.remove('active'));
            
            // Add active to clicked label and corresponding links
            this.classList.add('active');
            sectionLinks.forEach(links => {
                if (links.getAttribute('data-section') === targetSection) {
                    links.classList.add('active');
                }
            });
        });
    });
    
    // Check for Auto mode status and add indicator to AI Recommendation link
    function updateAutoModeIndicator() {
        try {
            const settings = JSON.parse(localStorage.getItem('autoModeSettings') || '{}');
            const navLink = document.querySelector('a[href="recommendation.html"]');
            
            if (navLink) {
                const existingIndicator = navLink.querySelector('.auto-indicator');
                if (existingIndicator) {
                    existingIndicator.remove();
                }
                
                // Reset link text to default
                const linkTextNode = Array.from(navLink.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
                if (linkTextNode) {
                    linkTextNode.textContent = 'AI Recommendation';
                } else {
                    navLink.textContent = 'AI Recommendation';
                }
                
                if (settings.enabled) {
                    const indicator = document.createElement('span');
                    indicator.className = 'auto-indicator';
                    indicator.style.cssText = 'margin-left: 0.5rem; font-size: 0.7rem; color: #ff4444; font-weight: 700; padding: 0.15rem 0.4rem; background: rgba(255, 68, 68, 0.15); border-radius: 4px; vertical-align: middle;';
                    indicator.textContent = 'AUTO';
                    navLink.appendChild(indicator);
                }
            }
        } catch (error) {
            console.error('Error updating auto mode indicator:', error);
        }
    }
    
    // Update indicator on page load
    updateAutoModeIndicator();
    
    // Listen for storage changes (when auto mode is toggled on another tab)
    window.addEventListener('storage', function(e) {
        if (e.key === 'autoModeSettings') {
            updateAutoModeIndicator();
        }
    });
});
