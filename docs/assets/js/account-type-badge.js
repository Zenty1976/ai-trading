// Account Type Badge - Shows whether using Paper Trading or Live Trading
async function displayAccountTypeBadge() {
    try {
        const response = await fetch('/api/real-trading/account-type');
        if (!response.ok) {
            console.warn('Could not fetch account type');
            return;
        }
        
        const data = await response.json();
        
        // Find all page titles with class "page-title"
        const pageTitles = document.querySelectorAll('.page-title');
        
        pageTitles.forEach(titleElement => {
            // Create badge element
            const badge = document.createElement('div');
            badge.style.cssText = `
                display: inline-block;
                margin-top: 6px;
                padding: 2px 8px;
                border-radius: 4px;
                font-size: 0.6rem;
                font-weight: 600;
                text-transform: uppercase;
                letter-spacing: 0.5px;
            `;
            
            if (data.is_paper) {
                // Paper Trading - Green badge
                badge.style.background = 'rgba(16, 185, 129, 0.1)';
                badge.style.border = '1.5px solid rgba(16, 185, 129, 0.4)';
                badge.style.color = '#10b981';
                badge.textContent = '🟢 Paper Trading';
            } else {
                // Live Trading - Red badge
                badge.style.background = 'rgba(239, 68, 68, 0.1)';
                badge.style.border = '1.5px solid rgba(239, 68, 68, 0.4)';
                badge.style.color = '#ef4444';
                badge.textContent = '🔴 Live Trading';
            }
            
            // Create container to stack badge below title (centered)
            const container = document.createElement('div');
            container.style.cssText = `
                display: flex;
                flex-direction: column;
                align-items: center;
                width: 100%;
            `;
            
            // Clone title content before clearing
            const titleContent = titleElement.innerHTML;
            titleElement.innerHTML = '';
            
            // Create title text element
            const titleText = document.createElement('span');
            titleText.innerHTML = titleContent;
            
            // Add title and badge to container
            container.appendChild(titleText);
            container.appendChild(badge);
            
            // Insert container into title element
            titleElement.appendChild(container);
        });
        
    } catch (error) {
        console.error('Error displaying account type badge:', error);
    }
}

// Auto-run when DOM is ready
document.addEventListener('DOMContentLoaded', displayAccountTypeBadge);
