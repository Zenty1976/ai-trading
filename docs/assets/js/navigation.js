// Navigation toggle functionality
document.addEventListener('DOMContentLoaded', function() {
    const sectionLabels = document.querySelectorAll('.nav-section-label');
    const sectionLinks = document.querySelectorAll('.nav-section-links');
    
    // Determine which section should be active based on current page
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    let activeSection = 'training'; // Default
    
    // Check if we're on a real-trading page
    if (currentPage === 'real-trading.html' || currentPage === 'trade-history.html' || currentPage === 'recommendation.html') {
        activeSection = 'real-trading';
    }
    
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
