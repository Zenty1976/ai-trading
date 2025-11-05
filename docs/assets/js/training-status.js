// Global training status checker for navbar
(function() {
    let trainingStatusInterval = null;
    
    async function checkTrainingStatus() {
        try {
            const response = await fetch('/api/analysis-logs');
            const data = await response.json();
            
            const spinner = document.getElementById('trainingStatusSpinner');
            if (!spinner) return;
            
            // Show spinner if training is running, hide otherwise
            if (data.status === 'running') {
                spinner.style.display = 'inline-block';
            } else {
                spinner.style.display = 'none';
            }
        } catch (error) {
            // Silently fail - don't spam console on other pages
        }
    }
    
    // Check status when page loads
    checkTrainingStatus();
    
    // Poll every 5 seconds to update navbar status
    trainingStatusInterval = setInterval(checkTrainingStatus, 5000);
})();
