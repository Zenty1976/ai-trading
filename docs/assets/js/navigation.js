// Navigation toggle functionality
document.addEventListener('DOMContentLoaded', function() {
    const navSections = document.querySelectorAll('.nav-section');
    
    navSections.forEach(section => {
        const label = section.querySelector('.nav-section-label');
        const links = section.querySelector('.nav-section-links');
        
        if (!label || !links) return;
        
        // Determine which section should be active based on current page
        const currentPage = window.location.pathname.split('/').pop() || 'index.html';
        const sectionLinks = links.querySelectorAll('.nav-link');
        let shouldBeActive = false;
        
        sectionLinks.forEach(link => {
            const linkHref = link.getAttribute('href');
            if (linkHref === currentPage) {
                shouldBeActive = true;
            }
        });
        
        // Set initial state
        if (shouldBeActive) {
            label.classList.add('active');
            links.classList.add('active');
        }
        
        // Toggle on click
        label.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Close other sections
            navSections.forEach(otherSection => {
                if (otherSection !== section) {
                    const otherLabel = otherSection.querySelector('.nav-section-label');
                    const otherLinks = otherSection.querySelector('.nav-section-links');
                    if (otherLabel && otherLinks) {
                        otherLabel.classList.remove('active');
                        otherLinks.classList.remove('active');
                    }
                }
            });
            
            // Toggle current section
            label.classList.toggle('active');
            links.classList.toggle('active');
        });
    });
});
