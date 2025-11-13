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
});
