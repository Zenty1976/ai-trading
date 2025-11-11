document.addEventListener('DOMContentLoaded', async function() {
    const agentSelect = document.getElementById('agentSelect');
    const dateSelect = document.getElementById('dateSelect');
    const getRecommendationBtn = document.getElementById('getRecommendationBtn');
    const recommendationStatus = document.getElementById('recommendationStatus');
    const recommendationEmpty = document.getElementById('recommendationEmpty');
    const recommendationResult = document.getElementById('recommendationResult');
    const recommendationText = document.getElementById('recommendationText');
    const resultAgent = document.getElementById('resultAgent');
    const resultDate = document.getElementById('resultDate');
    const debugToggle = document.getElementById('debugToggle');
    const debugSection = document.getElementById('debugSection');
    const debugPrompt = document.getElementById('debugPrompt');
    
    // Set default date to first day of training period (October 1, 2024)
    dateSelect.value = '2024-10-01';
    
    debugToggle.addEventListener('click', function() {
        const isVisible = debugSection.style.display !== 'none';
        debugSection.style.display = isVisible ? 'none' : 'block';
        debugToggle.querySelector('span').textContent = isVisible ? '▶' : '▼';
    });
    
    try {
        const response = await fetch('/api/agents');
        if (!response.ok) {
            throw new Error('Failed to fetch agents');
        }
        
        const agents = await response.json();
        
        agentSelect.innerHTML = '';
        agents.forEach(agent => {
            const option = document.createElement('option');
            option.value = agent;
            option.textContent = agent;
            agentSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading agents:', error);
        agentSelect.innerHTML = '<option value="">Error loading agents</option>';
    }
    
    getRecommendationBtn.addEventListener('click', async function() {
        const agent = agentSelect.value;
        const date = dateSelect.value;
        
        if (!agent || !date) {
            showStatus('Please select both agent and date', 'error');
            return;
        }
        
        getRecommendationBtn.disabled = true;
        getRecommendationBtn.textContent = 'Loading...';
        showStatus('Fetching stock prices and generating recommendation...', 'info');
        
        try {
            const response = await fetch('/api/recommendation', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ agent, date }),
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to get recommendation');
            }
            
            const data = await response.json();
            
            recommendationEmpty.style.display = 'none';
            recommendationResult.style.display = 'block';
            resultAgent.textContent = agent;
            resultDate.textContent = new Date(date).toLocaleDateString('en-US');
            recommendationText.textContent = data.recommendation;
            debugPrompt.textContent = data.prompt || 'Prompt not available';
            
            showStatus('Recommendation generated successfully!', 'success');
            setTimeout(() => {
                recommendationStatus.style.display = 'none';
            }, 3000);
        } catch (error) {
            console.error('Error getting recommendation:', error);
            showStatus(`Error: ${error.message}`, 'error');
        } finally {
            getRecommendationBtn.disabled = false;
            getRecommendationBtn.textContent = 'Get Recommendation';
        }
    });
    
    function showStatus(message, type) {
        const statusP = recommendationStatus.querySelector('p');
        statusP.textContent = message;
        
        if (type === 'error') {
            recommendationStatus.style.background = 'rgba(255, 68, 68, 0.1)';
            statusP.style.color = 'var(--error-color)';
        } else if (type === 'success') {
            recommendationStatus.style.background = 'rgba(76, 175, 80, 0.1)';
            statusP.style.color = 'var(--success-color)';
        } else {
            recommendationStatus.style.background = 'rgba(0, 212, 255, 0.1)';
            statusP.style.color = 'var(--accent-cyan)';
        }
        
        recommendationStatus.style.display = 'block';
    }
});
