// Prompt Recommendation Page JavaScript
let stocks = [];
let config = {
    agent: 'gpt-4o'
};

// Load saved configuration on page load
async function loadConfig() {
    try {
        const response = await fetch('/api/prompt/config');
        if (response.ok) {
            const data = await response.json();
            stocks = data.stocks || [];
            config = data.config || { agent: 'gpt-4o' };
            
            // Update UI
            renderStockList();
            document.getElementById('agentSelect').value = config.agent;
            updateSummary();
        }
    } catch (error) {
        console.error('Error loading config:', error);
    }
}

// Save configuration to server
async function saveConfig() {
    try {
        const response = await fetch('/api/prompt/config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                stocks: stocks,
                config: config
            })
        });
        
        if (!response.ok) {
            throw new Error('Failed to save configuration');
        }
    } catch (error) {
        console.error('Error saving config:', error);
        showError('Failed to save configuration');
    }
}

// Render the stock list
function renderStockList() {
    const stockList = document.getElementById('stockList');
    const emptyState = document.getElementById('stockListEmpty');
    
    if (stocks.length === 0) {
        stockList.style.display = 'none';
        emptyState.style.display = 'block';
        document.getElementById('generateRecommendationBtn').disabled = true;
        updateSummary();
        return;
    }
    
    stockList.style.display = 'block';
    emptyState.style.display = 'none';
    
    stockList.innerHTML = stocks.map((stock, index) => `
        <li style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; margin-bottom: 0.5rem; background: ${stock.enabled ? '#fff' : '#f9f9f9'};">
            <div style="display: flex; align-items: center; gap: 1rem; flex: 1;">
                <input 
                    type="checkbox" 
                    ${stock.enabled ? 'checked' : ''} 
                    onchange="toggleStock(${index})"
                    style="width: 18px; height: 18px; cursor: pointer;"
                >
                <span style="font-weight: 600; font-size: 1.1rem; font-family: monospace; color: ${stock.enabled ? '#333' : '#999'};">
                    ${stock.symbol}
                </span>
            </div>
            <button 
                onclick="removeStock(${index})" 
                class="btn-danger"
                style="padding: 0.4rem 0.8rem; font-size: 0.9rem;"
            >
                Remove
            </button>
        </li>
    `).join('');
    
    // Update generate button state
    const hasEnabledStocks = stocks.some(s => s.enabled);
    document.getElementById('generateRecommendationBtn').disabled = !hasEnabledStocks;
    
    updateSummary();
}

// Add a stock
function addStock() {
    const input = document.getElementById('stockSymbolInput');
    const symbol = input.value.trim().toUpperCase();
    
    // Validate input
    if (!symbol) {
        showError('Please enter a stock symbol');
        return;
    }
    
    if (!/^[A-Z]{1,6}$/.test(symbol)) {
        showError('Stock symbol must be 1-6 letters (A-Z)');
        return;
    }
    
    // Check for duplicates
    if (stocks.some(s => s.symbol === symbol)) {
        showError(`${symbol} is already in the list`);
        return;
    }
    
    // Add stock
    stocks.push({
        symbol: symbol,
        enabled: true
    });
    
    // Clear input and error
    input.value = '';
    hideError();
    
    // Update UI and save
    renderStockList();
    saveConfig();
}

// Remove a stock
function removeStock(index) {
    stocks.splice(index, 1);
    renderStockList();
    saveConfig();
}

// Toggle stock enabled state
function toggleStock(index) {
    stocks[index].enabled = !stocks[index].enabled;
    renderStockList();
    saveConfig();
}

// Update agent selection
function updateAgent() {
    const agentSelect = document.getElementById('agentSelect');
    config.agent = agentSelect.value;
    updateSummary();
    saveConfig();
}

// Update summary section
function updateSummary() {
    const enabledCount = stocks.filter(s => s.enabled).length;
    document.getElementById('summaryStockCount').textContent = enabledCount;
    document.getElementById('summaryAgent').textContent = getAgentDisplayName(config.agent);
    
    const summaryDiv = document.getElementById('configSummary');
    if (stocks.length > 0) {
        summaryDiv.style.display = 'block';
    } else {
        summaryDiv.style.display = 'none';
    }
}

// Get human-readable agent name
function getAgentDisplayName(agentId) {
    const names = {
        'gpt-4o': 'GPT-4o (OpenAI)',
        'gpt-4o-mini': 'GPT-4o Mini (OpenAI)',
        'claude-3-5-sonnet-20241022': 'Claude 3.5 Sonnet (Anthropic)',
        'deepseek-chat': 'DeepSeek Chat'
    };
    return names[agentId] || agentId;
}

// Generate recommendations
async function generateRecommendations() {
    const enabledStocks = stocks.filter(s => s.enabled);
    
    if (enabledStocks.length === 0) {
        showError('Please select at least one stock');
        return;
    }
    
    const generateBtn = document.getElementById('generateRecommendationBtn');
    const statusText = document.getElementById('generateStatus');
    
    // Update UI to loading state
    generateBtn.disabled = true;
    generateBtn.textContent = 'Generating...';
    statusText.textContent = 'Calling AI agent... This may take a moment.';
    statusText.style.color = '#666';
    
    try {
        const response = await fetch('/api/prompt/generate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                stocks: enabledStocks.map(s => s.symbol),
                agent: config.agent
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to generate recommendations');
        }
        
        const result = await response.json();
        
        // Display recommendations
        displayRecommendations(result);
        
        statusText.textContent = 'Recommendations generated successfully!';
        statusText.style.color = '#28a745';
        
    } catch (error) {
        console.error('Error generating recommendations:', error);
        statusText.textContent = `Error: ${error.message}`;
        statusText.style.color = '#ff4444';
    } finally {
        generateBtn.disabled = false;
        generateBtn.textContent = 'Generate Recommendations';
    }
}

// Display recommendations
function displayRecommendations(result) {
    const section = document.getElementById('recommendationsSection');
    const output = document.getElementById('recommendationsOutput');
    
    section.style.display = 'block';
    
    output.innerHTML = `
        <div style="margin-bottom: 1rem; padding: 1rem; background: #f0f8ff; border-radius: 8px;">
            <p style="margin: 0; font-size: 0.9rem; color: #666;">
                <strong>Agent:</strong> ${getAgentDisplayName(result.agent || config.agent)}
            </p>
            <p style="margin: 0.5rem 0 0 0; font-size: 0.9rem; color: #666;">
                <strong>Generated:</strong> ${new Date(result.timestamp).toLocaleString('da-DK')}
            </p>
        </div>
        <div style="white-space: pre-wrap; font-family: 'Courier New', monospace; font-size: 0.95rem; line-height: 1.6; padding: 1.5rem; background: #f9f9f9; border-radius: 8px; border: 1px solid #ddd;">
${result.recommendations || 'No recommendations available'}
        </div>
    `;
    
    // Scroll to recommendations
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Show error message
function showError(message) {
    const errorEl = document.getElementById('stockError');
    errorEl.textContent = message;
    errorEl.style.display = 'block';
}

// Hide error message
function hideError() {
    const errorEl = document.getElementById('stockError');
    errorEl.style.display = 'none';
}

// Event listeners
document.addEventListener('DOMContentLoaded', function() {
    // Load saved configuration
    loadConfig();
    
    // Add stock button
    document.getElementById('addStockBtn').addEventListener('click', addStock);
    
    // Add stock on Enter key
    document.getElementById('stockSymbolInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            addStock();
        }
    });
    
    // Agent selection
    document.getElementById('agentSelect').addEventListener('change', updateAgent);
    
    // Generate recommendations button
    document.getElementById('generateRecommendationBtn').addEventListener('click', generateRecommendations);
});
