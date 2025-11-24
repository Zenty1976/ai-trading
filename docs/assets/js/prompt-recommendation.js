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
    let recommendations = {}; // Store recommendations by symbol
    let priceCache = {}; // Cache for price data
    let tooltipChart = null; // Chart instance for tooltip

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
            stockItem.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; margin-bottom: 0.5rem; transition: background 0.2s;';
            
            // Hover events for price tooltip
            stockItem.addEventListener('mouseenter', function(e) {
                stockItem.style.background = 'rgba(0, 212, 255, 0.05)';
                showPriceTooltip(stock.symbol, e);
            });
            stockItem.addEventListener('mousemove', updateTooltipPosition);
            stockItem.addEventListener('mouseleave', function() {
                stockItem.style.background = 'var(--bg-primary)';
                hidePriceTooltip();
            });
            
            const leftSide = document.createElement('div');
            leftSide.style.cssText = 'display: flex; align-items: center; gap: 0.75rem; flex: 1;';
            
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = stock.enabled;
            checkbox.style.cssText = 'width: 18px; height: 18px; cursor: pointer; flex-shrink: 0;';
            checkbox.addEventListener('change', function() {
                stocks[index].enabled = this.checked;
                updateSummary();
                saveConfiguration();
            });
            
            // Symbol and recommendation container
            const symbolContainer = document.createElement('div');
            symbolContainer.style.cssText = 'flex: 1;';
            
            const symbolText = document.createElement('div');
            symbolText.textContent = stock.symbol;
            symbolText.style.cssText = 'color: var(--accent-cyan); font-weight: 600; font-size: 1rem;';
            symbolContainer.appendChild(symbolText);
            
            // Show recommendation if available
            const rec = recommendations[stock.symbol];
            if (rec) {
                const reasoningText = document.createElement('div');
                reasoningText.textContent = rec.reasoning;
                reasoningText.style.cssText = 'color: var(--text-secondary); font-size: 0.8rem; margin-top: 0.25rem; line-height: 1.4;';
                symbolContainer.appendChild(reasoningText);
            }
            
            const rightSide = document.createElement('div');
            rightSide.style.cssText = 'display: flex; align-items: center; gap: 0.75rem;';
            
            // Show action badge if recommendation exists
            if (rec) {
                const actionBadge = document.createElement('span');
                actionBadge.style.cssText = 'padding: 0.25rem 0.75rem; border-radius: 6px; font-weight: 600; font-size: 0.85rem; white-space: nowrap;';
                
                const action = (rec.action || 'HOLD').toUpperCase();
                if (action === 'BUY') {
                    actionBadge.style.color = 'var(--success-color)';
                    actionBadge.style.background = 'rgba(76, 175, 80, 0.2)';
                    actionBadge.textContent = 'BUY';
                } else if (action === 'SELL') {
                    actionBadge.style.color = 'var(--error-color)';
                    actionBadge.style.background = 'rgba(244, 67, 54, 0.2)';
                    actionBadge.textContent = 'SELL';
                } else {
                    actionBadge.style.color = 'var(--text-primary)';
                    actionBadge.style.background = 'rgba(255, 255, 255, 0.1)';
                    actionBadge.textContent = 'HOLD';
                }
                
                rightSide.appendChild(actionBadge);
            }
            
            const removeBtn = document.createElement('button');
            removeBtn.textContent = '×';
            removeBtn.style.cssText = 'width: 28px; height: 28px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 6px; color: var(--text-secondary); cursor: pointer; font-size: 1.2rem; line-height: 1; transition: all 0.2s; flex-shrink: 0;';
            removeBtn.addEventListener('click', function() {
                stocks.splice(index, 1);
                renderStockList();
                updateSummary();
                saveConfiguration();
            });
            
            rightSide.appendChild(removeBtn);
            
            leftSide.appendChild(checkbox);
            leftSide.appendChild(symbolContainer);
            stockItem.appendChild(leftSide);
            stockItem.appendChild(rightSide);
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
        const requestContent = document.getElementById('requestContent');
        const responseContent = document.getElementById('responseContent');

        // Show results section
        resultsSection.style.display = 'block';

        // data.recommendations is now an array of objects (not text to parse)
        const recs = data.recommendations || [];

        // Convert array to object keyed by symbol
        recommendations = {};
        recs.forEach(rec => {
            recommendations[rec.symbol] = rec;
        });

        // Re-render stock list with recommendations
        renderStockList();

        // Set debug sections - request is the full prompt text, response is JSON
        requestContent.textContent = data.request || '';
        
        // Format response as JSON for readability
        const responseObj = {
            market_overview: data.market_overview || '',
            recommendations: recs
        };
        responseContent.textContent = JSON.stringify(responseObj, null, 2);

        // Setup collapsible for details section
        setupCollapsible('detailsToggle', 'detailsSection');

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

    // Load price data for a symbol
    async function loadPriceData(symbol) {
        if (priceCache[symbol]) {
            return priceCache[symbol];
        }
        
        try {
            const response = await fetch(`/data/daily_prices_${symbol}.json`);
            if (response.ok) {
                const data = await response.json();
                
                // Check if data has "Time Series (Daily)" format
                if (data['Time Series (Daily)']) {
                    const timeSeries = data['Time Series (Daily)'];
                    const prices = Object.entries(timeSeries)
                        .map(([date, values]) => ({
                            date: date,
                            close: parseFloat(values['4. close']),
                            open: parseFloat(values['1. open']),
                            high: parseFloat(values['2. high']),
                            low: parseFloat(values['3. low']),
                            volume: parseInt(values['5. volume'])
                        }))
                        .sort((a, b) => new Date(a.date) - new Date(b.date))
                        .slice(-14); // Get last 14 days
                    
                    priceCache[symbol] = prices;
                    return prices;
                }
            }
        } catch (error) {
            console.error(`Error loading price data for ${symbol}:`, error);
        }
        return null;
    }

    // Create tooltip element
    const tooltip = document.createElement('div');
    tooltip.id = 'priceTooltip';
    tooltip.style.cssText = 'position: fixed; display: none; background: rgba(20, 30, 48, 0.98); border: 1px solid var(--border-color); border-radius: 12px; padding: 1rem; box-shadow: 0 8px 16px rgba(0,0,0,0.3); z-index: 10000; width: 320px; pointer-events: none;';
    tooltip.innerHTML = `
        <div style="margin-bottom: 0.5rem; color: var(--accent-cyan); font-weight: 600; font-size: 0.95rem;" id="tooltipSymbol"></div>
        <canvas id="tooltipChart" width="280" height="120"></canvas>
        <div style="margin-top: 0.5rem; color: var(--text-secondary); font-size: 0.75rem; text-align: center;" id="tooltipInfo"></div>
    `;
    document.body.appendChild(tooltip);

    // Show tooltip with price chart
    async function showPriceTooltip(symbol, event) {
        const prices = await loadPriceData(symbol);
        if (!prices || prices.length === 0) {
            return;
        }

        // Update tooltip content
        document.getElementById('tooltipSymbol').textContent = symbol;
        document.getElementById('tooltipInfo').textContent = `${prices.length} dages kursudvikling`;

        // Position tooltip
        const x = event.clientX + 15;
        const y = event.clientY + 15;
        tooltip.style.left = x + 'px';
        tooltip.style.top = y + 'px';
        tooltip.style.display = 'block';

        // Create chart
        const canvas = document.getElementById('tooltipChart');
        const ctx = canvas.getContext('2d');

        // Destroy previous chart if exists
        if (tooltipChart) {
            tooltipChart.destroy();
        }

        // Prepare data
        const labels = prices.map(p => {
            const date = new Date(p.date);
            return date.toLocaleDateString('da-DK', { day: '2-digit', month: '2-digit' });
        });
        const values = prices.map(p => p.close);

        // Create new chart
        tooltipChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Kurs',
                    data: values,
                    borderColor: 'rgb(0, 212, 255)',
                    backgroundColor: 'rgba(0, 212, 255, 0.1)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: true,
                    pointRadius: 2,
                    pointHoverRadius: 4
                }]
            },
            options: {
                responsive: false,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        enabled: false
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)'
                        },
                        ticks: {
                            color: 'rgba(255, 255, 255, 0.5)',
                            font: {
                                size: 9
                            },
                            maxRotation: 0
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)'
                        },
                        ticks: {
                            color: 'rgba(255, 255, 255, 0.5)',
                            font: {
                                size: 9
                            },
                            callback: function(value) {
                                return '$' + value.toFixed(0);
                            }
                        }
                    }
                }
            }
        });
    }

    // Hide tooltip
    function hidePriceTooltip() {
        tooltip.style.display = 'none';
        if (tooltipChart) {
            tooltipChart.destroy();
            tooltipChart = null;
        }
    }

    // Update tooltip position on mouse move
    function updateTooltipPosition(event) {
        if (tooltip.style.display === 'block') {
            const x = event.clientX + 15;
            const y = event.clientY + 15;
            tooltip.style.left = x + 'px';
            tooltip.style.top = y + 'px';
        }
    }

    // Initialize
    await loadConfiguration();
});
