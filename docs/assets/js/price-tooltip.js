// Shared price tooltip functionality with hover chart
const PriceTooltip = (function() {
    let priceCache = {};
    let tooltipChart = null;
    let tooltip = null;

    // Initialize tooltip element
    function init() {
        if (tooltip) return; // Already initialized

        tooltip = document.createElement('div');
        tooltip.id = 'priceTooltip';
        tooltip.style.cssText = 'position: fixed; display: none; background: rgba(20, 30, 48, 0.98); border: 1px solid var(--border-color); border-radius: 12px; padding: 1rem; box-shadow: 0 8px 16px rgba(0,0,0,0.3); z-index: 10000; width: 320px; pointer-events: none;';
        tooltip.innerHTML = `
            <div style="margin-bottom: 0.5rem; color: var(--accent-cyan); font-weight: 600; font-size: 0.95rem;" id="tooltipSymbol"></div>
            <canvas id="tooltipChart" width="280" height="120"></canvas>
            <div style="margin-top: 0.5rem; color: var(--text-secondary); font-size: 0.75rem; text-align: center;" id="tooltipInfo"></div>
        `;
        document.body.appendChild(tooltip);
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

    // Show tooltip with price chart
    async function show(symbol, event) {
        init(); // Make sure tooltip is initialized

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
    function hide() {
        if (tooltip) {
            tooltip.style.display = 'none';
        }
        if (tooltipChart) {
            tooltipChart.destroy();
            tooltipChart = null;
        }
    }

    // Update tooltip position on mouse move
    function updatePosition(event) {
        if (tooltip && tooltip.style.display === 'block') {
            const x = event.clientX + 15;
            const y = event.clientY + 15;
            tooltip.style.left = x + 'px';
            tooltip.style.top = y + 'px';
        }
    }

    // Public API
    return {
        show: show,
        hide: hide,
        updatePosition: updatePosition
    };
})();
