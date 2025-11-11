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
    
    dateSelect.valueAsDate = new Date();
    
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
        agentSelect.innerHTML = '<option value="">Fejl ved hentning af agenter</option>';
    }
    
    getRecommendationBtn.addEventListener('click', async function() {
        const agent = agentSelect.value;
        const date = dateSelect.value;
        
        if (!agent || !date) {
            showStatus('Vælg venligst både agent og dato', 'error');
            return;
        }
        
        getRecommendationBtn.disabled = true;
        getRecommendationBtn.textContent = '⏳ Henter anbefaling...';
        showStatus('Henter aktiekurser og genererer anbefaling...', 'info');
        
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
            resultDate.textContent = new Date(date).toLocaleDateString('da-DK');
            recommendationText.textContent = data.recommendation;
            
            showStatus('Anbefaling hentet succesfuldt!', 'success');
            setTimeout(() => {
                recommendationStatus.style.display = 'none';
            }, 3000);
        } catch (error) {
            console.error('Error getting recommendation:', error);
            showStatus(`Fejl: ${error.message}`, 'error');
        } finally {
            getRecommendationBtn.disabled = false;
            getRecommendationBtn.textContent = '🤖 Hent Anbefaling';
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
