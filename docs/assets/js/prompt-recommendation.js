document.addEventListener('DOMContentLoaded', async function() {
    const stockSymbolInput = document.getElementById('stockSymbolInput');
    const addStockBtn = document.getElementById('addStockBtn');
    const stockError = document.getElementById('stockError');
    const stockListContainer = document.getElementById('stockListContainer');
    const stockListEmpty = document.getElementById('stockListEmpty');
    const stockList = document.getElementById('stockList');
    const agentSelect = document.getElementById('agentSelect');
    const generateRecommendationBtn = document.getElementById('generateRecommendationBtn');
    const generateStatus = document.getElementById('generateStatus');
    const configSummary = document.getElementById('configSummary');
    const summaryStockCount = document.getElementById('summaryStockCount');
    const summaryAgent = document.getElementById('summaryAgent');
    const resultsSection = document.getElementById('resultsSection');

    // State
    let stocks = [];
    let selectedAgent = 'gpt-4o';

    // Load configuration from server
    async function loadConfiguration() {
        try {
            const response = await fetch('/api/prompt/config');
            if (response.ok) {
                const config = await response.json();
                stocks = config.stocks || [];
                selectedAgent = config.config?.agent || 'gpt-4o';
                agentSelect.value = selectedAgent;
                renderStockList();
                updateSummary();
            }
        } catch (error) {
            console.error('Error loading configuration:', error);
        }
    }

    // Save configuration to server
    async function saveConfiguration() {
        try {
            const config = {
                stocks: stocks,
                config: { agent: selectedAgent }
            };
            const response = await fetch('/api/prompt/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(config)
            });
            if (!response.ok) {
                console.error('Error saving configuration');
            }
        } catch (error) {
            console.error('Error saving configuration:', error);
        }
    }

    // Add stock
    addStockBtn.addEventListener('click', function() {
        const symbol = stockSymbolInput.value.trim().toUpperCase();
        
        if (!symbol) {
            showError('Please enter a stock symbol');
            return;
        }
        
        if (!/^[A-Z]{1,6}$/.test(symbol)) {
            showError('Invalid stock symbol. Use 1-6 letters only.');
            return;
        }
        
        if (stocks.some(s => s.symbol === symbol)) {
            showError('Stock already added');
            return;
        }
        
        stocks.push({ symbol: symbol, enabled: true });
        stockSymbolInput.value = '';
        hideError();
        renderStockList();
        updateSummary();
        saveConfiguration();
    });

    // Enter key support
    stockSymbolInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            addStockBtn.click();
        }
    });

    // Show/hide error
    function showError(message) {
        stockError.textContent = message;
        stockError.style.display = 'block';
    }

    function hideError() {
        stockError.style.display = 'none';
    }

    // Render stock list
    function renderStockList() {
        if (stocks.length === 0) {
            stockListEmpty.style.display = 'block';
            stockList.style.display = 'none';
            return;
        }

        stockListEmpty.style.display = 'none';
        stockList.style.display = 'block';
        stockList.innerHTML = '';

        stocks.forEach((stock, index) => {
            const stockItem = document.createElement('div');
            stockItem.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 0.5rem;';
            
            const leftSide = document.createElement('div');
            leftSide.style.cssText = 'display: flex; align-items: center; gap: 0.75rem;';
            
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = stock.enabled;
            checkbox.style.cssText = 'width: 18px; height: 18px; cursor: pointer;';
            checkbox.addEventListener('change', function() {
                stocks[index].enabled = this.checked;
                updateSummary();
                saveConfiguration();
            });
            
            const symbolText = document.createElement('span');
            symbolText.textContent = stock.symbol;
            symbolText.style.cssText = 'color: var(--accent-cyan); font-weight: 600; font-size: 1rem;';
            
            const removeBtn = document.createElement('button');
            removeBtn.textContent = '×';
            removeBtn.style.cssText = 'width: 28px; height: 28px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 6px; color: var(--text-secondary); cursor: pointer; font-size: 1.2rem; line-height: 1; transition: all 0.2s;';
            removeBtn.addEventListener('click', function() {
                stocks.splice(index, 1);
                renderStockList();
                updateSummary();
                saveConfiguration();
            });
            
            leftSide.appendChild(checkbox);
            leftSide.appendChild(symbolText);
            stockItem.appendChild(leftSide);
            stockItem.appendChild(removeBtn);
            stockList.appendChild(stockItem);
        });
    }

    // Update summary and button state
    function updateSummary() {
        const enabledStocks = stocks.filter(s => s.enabled);
        const count = enabledStocks.length;
        
        summaryStockCount.textContent = count;
        summaryAgent.textContent = getAgentDisplayName(selectedAgent);
        
        if (count > 0) {
            configSummary.style.display = 'block';
            generateRecommendationBtn.disabled = false;
            generateRecommendationBtn.style.background = 'linear-gradient(135deg, var(--accent-cyan), var(--accent-blue))';
            generateRecommendationBtn.style.cursor = 'pointer';
        } else {
            configSummary.style.display = 'none';
            generateRecommendationBtn.disabled = true;
            generateRecommendationBtn.style.background = 'var(--bg-secondary)';
            generateRecommendationBtn.style.cursor = 'not-allowed';
        }
    }

    // Get agent display name
    function getAgentDisplayName(agent) {
        const names = {
            'gpt-4o': 'GPT-4o',
            'gpt-4o-mini': 'GPT-4o Mini',
            'claude-3-5-sonnet-20241022': 'Claude 3.5 Sonnet',
            'deepseek-chat': 'DeepSeek Chat'
        };
        return names[agent] || agent;
    }

    // Agent selection change
    agentSelect.addEventListener('change', function() {
        selectedAgent = this.value;
        updateSummary();
        saveConfiguration();
    });

    // Generate recommendations
    generateRecommendationBtn.addEventListener('click', async function() {
        const enabledStocks = stocks.filter(s => s.enabled);
        
        if (enabledStocks.length === 0) {
            generateStatus.textContent = 'Please select at least one stock';
            generateStatus.style.color = 'var(--error-color)';
            return;
        }

        generateRecommendationBtn.disabled = true;
        generateRecommendationBtn.textContent = 'Generating...';
        generateStatus.textContent = 'Fetching market data and generating AI recommendations...';
        generateStatus.style.color = 'var(--accent-cyan)';

        try {
            const response = await fetch('/api/prompt/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    stocks: enabledStocks.map(s => s.symbol),
                    agent: selectedAgent
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to generate recommendations');
            }

            displayRecommendations(data);
            generateStatus.textContent = 'Recommendations generated successfully';
            generateStatus.style.color = 'var(--success-color)';

        } catch (error) {
            console.error('Error generating recommendations:', error);
            generateStatus.textContent = `Error: ${error.message}`;
            generateStatus.style.color = 'var(--error-color)';
        } finally {
            generateRecommendationBtn.disabled = false;
            generateRecommendationBtn.textContent = 'Generate Recommendations';
            updateSummary();
        }
    });

    // Display recommendations
    function displayRecommendations(data) {
        const resultsMetadata = document.getElementById('resultsMetadata');
        const summaryEmpty = document.getElementById('summaryEmpty');
        const summaryBuy = document.getElementById('summaryBuy');
        const summarySell = document.getElementById('summarySell');
        const summaryHold = document.getElementById('summaryHold');
        const buyList = document.getElementById('buyList');
        const sellList = document.getElementById('sellList');
        const holdList = document.getElementById('holdList');
        const requestContent = document.getElementById('requestContent');
        const responseContent = document.getElementById('responseContent');

        // Show results section
        resultsSection.style.display = 'block';

        // Set metadata
        const timestamp = new Date(data.timestamp).toLocaleString('da-DK', {
            timeZone: 'Europe/Copenhagen',
            hour12: false,
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        resultsMetadata.innerHTML = `<strong>Agent:</strong> ${getAgentDisplayName(data.agent)} | <strong>Date:</strong> ${data.date} | <strong>Generated:</strong> ${timestamp}`;

        // data.recommendations is now an array of objects (not text to parse)
        const recommendations = data.recommendations || [];

        // Clear lists
        buyList.innerHTML = '';
        sellList.innerHTML = '';
        holdList.innerHTML = '';

        // Populate lists
        let hasBuy = false, hasSell = false, hasHold = false;

        recommendations.forEach(rec => {
            const item = document.createElement('li');
            item.style.cssText = 'padding: 0.5rem 0; color: var(--text-primary); font-size: 0.95rem;';
            item.innerHTML = `<strong>${rec.symbol}</strong>: ${rec.reasoning}`;

            const action = (rec.action || '').toUpperCase();
            if (action === 'BUY') {
                buyList.appendChild(item);
                hasBuy = true;
            } else if (action === 'SELL') {
                sellList.appendChild(item);
                hasSell = true;
            } else if (action === 'HOLD') {
                holdList.appendChild(item);
                hasHold = true;
            }
        });

        // Show/hide sections
        summaryEmpty.style.display = (!hasBuy && !hasSell && !hasHold) ? 'block' : 'none';
        summaryBuy.style.display = hasBuy ? 'block' : 'none';
        summarySell.style.display = hasSell ? 'block' : 'none';
        summaryHold.style.display = hasHold ? 'block' : 'none';

        // Set debug sections - request is the full prompt text, response is JSON
        requestContent.textContent = data.request || '';
        
        // Format response as JSON for readability
        const responseObj = {
            market_overview: data.market_overview || '',
            recommendations: recommendations
        };
        responseContent.textContent = JSON.stringify(responseObj, null, 2);

        // Setup collapsible sections
        setupCollapsible('requestToggle', 'requestSection');
        setupCollapsible('responseToggle', 'responseSection');

        // Scroll to results
        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // Parse recommendations from AI response
    function parseRecommendations(text) {
        const recommendations = [];
        const lines = text.split('\n');
        
        let currentStock = null;
        let currentAction = null;
        let currentReasoning = [];

        lines.forEach(line => {
            line = line.trim();
            
            // Match stock symbol patterns like "AAPL:" or "**AAPL**:"
            const stockMatch = line.match(/^\*{0,2}([A-Z]{1,6})\*{0,2}:?/);
            if (stockMatch) {
                // Save previous stock if exists
                if (currentStock) {
                    recommendations.push({
                        symbol: currentStock,
                        action: currentAction || 'HOLD',
                        reasoning: currentReasoning.join(' ').trim()
                    });
                }
                
                currentStock = stockMatch[1];
                currentAction = null;
                currentReasoning = [];
                
                // Check for action in the same line
                const upperLine = line.toUpperCase();
                if (upperLine.includes('BUY')) currentAction = 'BUY';
                else if (upperLine.includes('SELL')) currentAction = 'SELL';
                else if (upperLine.includes('HOLD')) currentAction = 'HOLD';
                
                // Extract reasoning from same line
                const reasoningText = line.replace(/^\*{0,2}[A-Z]{1,6}\*{0,2}:?\s*/i, '').trim();
                if (reasoningText) {
                    currentReasoning.push(reasoningText);
                }
            } else if (currentStock && line) {
                // Check for action keywords
                const upperLine = line.toUpperCase();
                if (!currentAction) {
                    if (upperLine.includes('BUY')) currentAction = 'BUY';
                    else if (upperLine.includes('SELL')) currentAction = 'SELL';
                    else if (upperLine.includes('HOLD')) currentAction = 'HOLD';
                }
                
                // Add to reasoning
                currentReasoning.push(line);
            }
        });

        // Save last stock
        if (currentStock) {
            recommendations.push({
                symbol: currentStock,
                action: currentAction || 'HOLD',
                reasoning: currentReasoning.join(' ').trim()
            });
        }

        return recommendations;
    }

    // Setup collapsible sections
    function setupCollapsible(toggleId, sectionId) {
        const toggle = document.getElementById(toggleId);
        const section = document.getElementById(sectionId);
        
        if (toggle && section) {
            toggle.onclick = function() {
                const arrow = this.querySelector('span');
                if (section.style.display === 'none') {
                    section.style.display = 'block';
                    arrow.textContent = '▼';
                } else {
                    section.style.display = 'none';
                    arrow.textContent = '▶';
                }
            };
        }
    }

    // Initialize
    await loadConfiguration();
});
