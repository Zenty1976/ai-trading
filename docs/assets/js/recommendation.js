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
    const responseToggle = document.getElementById('responseToggle');
    const responseSection = document.getElementById('responseSection');
    const summaryEmpty = document.getElementById('summaryEmpty');
    const summaryBuy = document.getElementById('summaryBuy');
    const summarySell = document.getElementById('summarySell');
    const summaryHold = document.getElementById('summaryHold');
    const buyList = document.getElementById('buyList');
    const sellList = document.getElementById('sellList');
    const holdList = document.getElementById('holdList');
    
    // Set default date to first day of training period (October 1, 2024)
    dateSelect.value = '2024-10-01';
    
    debugToggle.addEventListener('click', function() {
        const isVisible = debugSection.style.display !== 'none';
        debugSection.style.display = isVisible ? 'none' : 'block';
        debugToggle.querySelector('span').textContent = isVisible ? '▶' : '▼';
    });
    
    responseToggle.addEventListener('click', function() {
        const isVisible = responseSection.style.display !== 'none';
        responseSection.style.display = isVisible ? 'none' : 'block';
        responseToggle.querySelector('span').textContent = isVisible ? '▶' : '▼';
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
            
            // Parse and display summary
            displaySummary(data.recommendation);
            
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
    
    function parseRecommendation(text) {
        const buyRecommendations = [];
        const sellRecommendations = [];
        const holdRecommendations = [];
        
        // Split into lines for parsing
        const lines = text.split('\n');
        
        // Common stock symbols pattern (2-5 uppercase letters)
        const stockPattern = /\b([A-Z]{2,5})\b/g;
        
        // Pattern for actions - more flexible to catch various formats
        const buyPattern = /\b(BUY|PURCHASE|ACQUIRE|LONG):\s*/i;
        const sellPattern = /\b(SELL|SHORT|EXIT|CLOSE):\s*/i;
        const holdPattern = /\b(HOLD|KEEP|MAINTAIN):\s*/i;
        
        // Price pattern
        const pricePattern = /\$(\d+\.?\d*)/g;
        
        // Quantity pattern - looks for numbers before or after stock symbols
        const quantityPattern = /(\d+)\s*(shares?|stocks?|units?)?/gi;
        
        // Helper function to find reasoning for a specific stock in the full text
        function findReasoningForStock(stock, fullText) {
            // Look for patterns like:
            // "AAPL: reasoning here"
            // "AAPL - reasoning here"
            // "Apple (AAPL): reasoning here"
            // Or reasoning on next line after stock mention
            
            const lines = fullText.split('\n');
            let foundStockLine = -1;
            
            // First pass: find where this stock is mentioned in a BUY/SELL/HOLD line
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if ((buyPattern.test(line) || sellPattern.test(line) || holdPattern.test(line)) && 
                    line.includes(stock)) {
                    foundStockLine = i;
                    break;
                }
            }
            
            if (foundStockLine === -1) return '';
            
            // Try to find reasoning in the following lines
            let reasoning = '';
            
            // Check if reasoning is on the same line after the price
            const sameLine = lines[foundStockLine];
            const afterPriceMatch = sameLine.match(/\$\d+\.?\d*\s*[-:]\s*(.+)/);
            if (afterPriceMatch && afterPriceMatch[1] && afterPriceMatch[1].length > 15) {
                reasoning = afterPriceMatch[1].trim();
            }
            
            // If not found on same line, look in next few lines
            if (!reasoning && foundStockLine + 1 < lines.length) {
                for (let i = foundStockLine + 1; i < Math.min(foundStockLine + 5, lines.length); i++) {
                    const nextLine = lines[i].trim();
                    
                    // Stop if we hit another BUY/SELL/HOLD line
                    if (buyPattern.test(nextLine) || sellPattern.test(nextLine) || holdPattern.test(nextLine)) {
                        break;
                    }
                    
                    // Skip empty lines
                    if (!nextLine) continue;
                    
                    // Check if this line mentions the stock (could be reasoning for it)
                    if (nextLine.toLowerCase().includes(stock.toLowerCase()) || 
                        nextLine.match(/^[\*\-\•]?\s*[A-Z][a-z]/)) {
                        // Clean up the line
                        let cleanLine = nextLine.replace(/^[\*\-\•]\s*/, '');
                        cleanLine = cleanLine.replace(new RegExp(`^${stock}[:\\s-]+`, 'i'), '');
                        
                        if (cleanLine.length > 15) {
                            reasoning = cleanLine;
                            break;
                        }
                    }
                }
            }
            
            // Limit to reasonable length and add ellipsis
            if (reasoning.length > 80) {
                reasoning = reasoning.substring(0, 77) + '...';
            }
            
            return reasoning;
        }
        
        // Parse each line to find recommendations
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // Skip empty lines
            if (!line.trim()) continue;
            
            // Check for buy signals
            if (buyPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const prices = [...line.matchAll(pricePattern)].map(m => `$${m[1]}`);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        // Skip common words that match stock pattern
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const price = prices[idx] || prices[0] || '';
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = buyRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            buyRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions favorable'
                            });
                        }
                    });
                }
            }
            
            // Check for sell signals
            if (sellPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const prices = [...line.matchAll(pricePattern)].map(m => `$${m[1]}`);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const price = prices[idx] || prices[0] || '';
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = sellRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            sellRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions suggest exit'
                            });
                        }
                    });
                }
            }
            
            // Check for hold signals
            if (holdPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = holdRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            holdRecommendations.push({ 
                                symbol: stock,
                                quantity: quantity,
                                rationale: rationale || 'Maintaining current position'
                            });
                        }
                    });
                }
            }
        }
        
        return { buyRecommendations, sellRecommendations, holdRecommendations };
    }
    
    function displaySummary(text) {
        const { buyRecommendations, sellRecommendations, holdRecommendations } = parseRecommendation(text);
        
        // Clear previous lists
        buyList.innerHTML = '';
        sellList.innerHTML = '';
        holdList.innerHTML = '';
        
        // Show/hide sections based on content
        const hasAnyRecommendations = buyRecommendations.length > 0 || 
                                       sellRecommendations.length > 0 || 
                                       holdRecommendations.length > 0;
        
        summaryEmpty.style.display = hasAnyRecommendations ? 'none' : 'block';
        
        // Display buy recommendations
        if (buyRecommendations.length > 0) {
            summaryBuy.style.display = 'block';
            buyRecommendations.forEach(rec => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(76, 175, 80, 0.1); border-left: 3px solid var(--success-color); margin-bottom: 0.5rem; border-radius: 4px;';
                
                const quantityText = rec.quantity ? `${rec.quantity} shares` : '';
                const priceText = rec.price ? rec.price : '';
                const detailsText = [quantityText, priceText].filter(x => x).join(' @ ');
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--success-color);">${rec.symbol}</span>
                            ${detailsText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>` : ''}
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                buyList.appendChild(li);
            });
        } else {
            summaryBuy.style.display = 'none';
        }
        
        // Display sell recommendations
        if (sellRecommendations.length > 0) {
            summarySell.style.display = 'block';
            sellRecommendations.forEach(rec => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(255, 68, 68, 0.1); border-left: 3px solid var(--error-color); margin-bottom: 0.5rem; border-radius: 4px;';
                
                const quantityText = rec.quantity ? `${rec.quantity} shares` : '';
                const priceText = rec.price ? rec.price : '';
                const detailsText = [quantityText, priceText].filter(x => x).join(' @ ');
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--error-color);">${rec.symbol}</span>
                            ${detailsText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>` : ''}
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                sellList.appendChild(li);
            });
        } else {
            summarySell.style.display = 'none';
        }
        
        // Display hold recommendations
        if (holdRecommendations.length > 0) {
            summaryHold.style.display = 'block';
            holdRecommendations.forEach(rec => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(0, 212, 255, 0.1); border-left: 3px solid var(--accent-cyan); margin-bottom: 0.5rem; border-radius: 4px;';
                
                const quantityText = rec.quantity ? `${rec.quantity} shares` : '';
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--accent-cyan);">${rec.symbol}</span>
                            ${quantityText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${quantityText}</span>` : ''}
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                holdList.appendChild(li);
            });
        } else {
            summaryHold.style.display = 'none';
        }
    }
    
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
