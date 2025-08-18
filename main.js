import { getProjectById, getProjectBySlug, getAllProjectRevisions, getProjectRevision, getAssets } from './api.js';
import confetti from 'canvas-confetti';

const projectInput = document.getElementById('projectInput');
const searchBtn = document.getElementById('searchBtn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const results = document.getElementById('results');
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContent = document.getElementById('tab-content');

let currentProject = null;
let currentRevisions = [];
let currentProjectId = null; // Can be string ID or { username, slug }

// Event listeners
searchBtn.addEventListener('click', handleSearch);
projectInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSearch();
});

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

async function handleSearch() {
    const input = projectInput.value.trim();
    if (!input) return;

    showLoading();
    hideError();
    hideResults();

    try {
        currentProjectId = parseProjectIdentifier(input);
        
        let projectData;
        if (currentProjectId.type === 'id') {
            projectData = await getProjectById(currentProjectId.value);
        } else {
            projectData = await getProjectBySlug(currentProjectId.username, currentProjectId.slug);
        }

        // The project ID is needed for subsequent calls, which might not be available from a slug lookup directly in our identifier
        const actualProjectId = projectData.project.id;
        const allRevisions = await getAllProjectRevisions(actualProjectId);
        
        currentProject = projectData;
        currentRevisions = allRevisions;
        
        confetti({
            particleCount: 100,
            spread: 70,
            origin: { y: 0.6 }
        });

        displayResults();
    } catch (err) {
        console.error(err);
        showError(`Failed to fetch project. ${err.message}`);
    } finally {
        hideLoading();
    }
}

function parseProjectIdentifier(input) {
    // 1. Try to parse as a URL
    try {
        const url = new URL(input);
        const pathname = url.pathname;

        // https://websim.com/p/PROJECT_ID...
        const projectMatch = pathname.match(/^\/p\/([a-z0-9_-]{20})/);
        if (projectMatch) {
            return { type: 'id', value: projectMatch[1] };
        }

        // https://websim.com/@USERNAME/SLUG...
        const slugMatch = pathname.match(/^\/(@[^/]+)\/([^/]+)/);
        if (slugMatch) {
            return { type: 'slug', username: slugMatch[1].substring(1), slug: slugMatch[2] };
        }
    } catch (e) {
        // Not a valid URL, proceed to other checks
    }

    // 2. Try to parse as @username/slug
    const atSlugMatch = input.match(/^@([^/]+)\/([^/]+)/);
    if (atSlugMatch) {
        return { type: 'slug', username: atSlugMatch[1], slug: atSlugMatch[2] };
    }

    // 3. Try to parse as username/slug
    const slugMatch = input.match(/^([a-zA-Z0-9_]{3,32})\/([a-zA-Z0-9-]{3,50})$/);
     if (slugMatch) {
        return { type: 'slug', username: slugMatch[1], slug: slugMatch[2] };
    }

    // 4. Assume it's a project ID
    if (/^[a-z0-9_-]{20}$/.test(input)) {
        return { type: 'id', value: input };
    }

    throw new Error(`Invalid project identifier: "${input}".`);
}

function displayResults() {
    if (!currentProject) return;

    document.getElementById('projectTitle').textContent = currentProject.project.title || 'Untitled Project';
    displayProjectStats();
    switchTab('overview');
    showResults();
}

function displayProjectStats() {
    const stats = document.getElementById('projectStats');
    const { views, likes, comments } = currentProject.project.stats;
    
    stats.innerHTML = `
        <div class="stat-item">
            <div class="stat-value">${views || 0}</div>
            <div class="stat-label">Views</div>
        </div>
        <div class="stat-item">
            <div class="stat-value">${likes || 0}</div>
            <div class="stat-label">Likes</div>
        </div>
        <div class="stat-item">
            <div class="stat-value">${comments || 0}</div>
            <div class="stat-label">Comments</div>
        </div>
    `;
}

async function switchTab(tab) {
    tabBtns.forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-tab="${tab}"]`).classList.add('active');

    switch (tab) {
        case 'overview':
            await displayOverview();
            break;
        case 'versions':
            await displayVersions();
            break;
        case 'prompts':
            await displayPrompts();
            break;
        case 'changelog':
            await displayChangelog();
            break;
        case 'assets':
            await displayAssets();
            break;
    }
}

async function displayOverview() {
    const { project, site } = currentProject;
    const { uniqueModels, totalCost, modelUsage, perModel, totalUses, deprecatedModels } = calculateModelUsageAndCost(currentRevisions);
    
    // Build usage bar HTML if there are models
    let usageBarHtml = '';
    if (Object.keys(perModel).length > 0) {
        // pick some restrained colors for segments
        const palette = ['#00d4ff','#00a8cc','#4CAF50','#FF9800','#FF5722','#9C27B0','#607D8B'];
        
        // Bar 1: Credit Usage Percentage
        let creditSegments = '';
        const modelsWithCost = Object.entries(perModel).filter(([model, info]) => info.cost > 0);
        
        if (modelsWithCost.length > 0) {
            let i = 0;
            creditSegments = modelsWithCost.map(([model, info]) => {
                const color = palette[i % palette.length];
                i++;
                const isDeprecated = deprecatedModels.has(model);
                const modelName = `${escapeHtml(model)}${isDeprecated ? ' (deprecated)' : ''}`;
                return `<div class="usage-segment" title="${modelName}: ${info.cost} credit(s) (${info.costPercent}%)" style="flex:${info.costPercent};background:${color}"><div class="usage-seg-label"><span class="model-name">${escapeHtml(model)}</span><span class="model-cost">${info.costPercent}%</span></div></div>`;
            }).join('');
        }

        // Bar 2: Version Usage Percentage
        let versionSegments = '';
        let i = 0;
        versionSegments = Object.entries(perModel).map(([model, info]) => {
            const color = palette[i % palette.length];
            i++;
            const isDeprecated = deprecatedModels.has(model);
            const modelName = `${escapeHtml(model)}${isDeprecated ? ' (deprecated)' : ''}`;
            return `<div class="usage-segment" title="${modelName}: ${info.uses} version(s) (${info.percent}%)" style="flex:${info.percent};background:${color}"><div class="usage-seg-label"><span class="model-name">${escapeHtml(model)}</span><span class="model-cost">${info.percent}%</span></div></div>`;
        }).join('');
        
        usageBarHtml = `
            <div class="usage-bar-wrapper">
                <h4>Credit Usage Breakdown</h4>
                ${creditSegments ? `<div class="usage-bar">${creditSegments}</div>` : '<p>No credits have been used on this project.</p>'}
            </div>
            <div class="usage-bar-wrapper">
                <h4>Version Count Breakdown</h4>
                <div class="usage-bar">${versionSegments}</div>
            </div>
        `;
    }

    tabContent.innerHTML = `
        <div class="version-card">
            <h3>Project Information</h3>
            <div class="version-meta">
                <div class="meta-item">
                    <span class="meta-label">Project ID:</span>
                    <span class="meta-value">${project.id}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Created:</span>
                    <span class="meta-value">${new Date(project.created_at).toLocaleDateString()}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Updated:</span>
                    <span class="meta-value">${new Date(project.updated_at).toLocaleDateString()}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Visibility:</span>
                    <span class="meta-value">${project.visibility}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Current Version:</span>
                    <span class="meta-value">${project.current_version || 'N/A'}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Posted:</span>
                    <span class="meta-value">${project.posted ? 'Yes' : 'No'}</span>
                </div>
            </div>
            
            ${project.description ? `
                <h4>Description</h4>
                <p>${project.description}</p>
            ` : ''}
        </div>

        <div class="version-card">
            <h3>Model Usage & Cost</h3>
            <div class="version-meta">
                <div class="meta-item">
                    <span class="meta-label">Models Used:</span>
                    <span class="meta-value">${uniqueModels.length > 0 ? uniqueModels.map(m => `${m}${deprecatedModels.has(m) ? ' (deprecated)' : ''}`).join(', ') : 'None'}</span>
                </div>
                 <div class="meta-item">
                    <span class="meta-label">Estimated Total Credits:</span>
                    <span class="meta-value">${totalCost} credits</span>
                </div>
            </div>

            ${Object.keys(modelUsage).length > 0 ? `
                <h4>Usage Per Model</h4>
                <div class="version-meta">
                    ${Object.entries(modelUsage).map(([model, count]) => `
                        <div class="meta-item">
                            <span class="meta-label">${model}${deprecatedModels.has(model) ? ' (deprecated)' : ''}:</span>
                            <span class="meta-value">${count} version${count > 1 ? 's' : ''} — ${perModel[model].cost}c</span>
                        </div>
                    `).join('')}
                </div>
                ${usageBarHtml}
            ` : ''}
        </div>
            
        ${site ? `
            <div class="version-card">
                <h4>Current Site</h4>
                <div class="version-meta">
                    <div class="meta-item">
                        <span class="meta-label">Site ID:</span>
                        <span class="meta-value">${site.id}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">Model:</span>
                        <span class="meta-value">${site.model || 'Unknown'}</span>
                    </div>
                    <div class="meta-item">
                        <span class="meta-label">State:</span>
                        <span class="meta-value">${site.state}</span>
                    </div>
                </div>
            </div>
        ` : ''}
    `;
}

async function displayVersions() {
    tabContent.innerHTML = '<h3>All Versions</h3>';
    
    for (const { project_revision: revision } of currentRevisions) {
        const versionCard = document.createElement('div');
        versionCard.className = 'version-card';
        
        versionCard.innerHTML = `
            <div class="version-header">
                <h4 class="version-number">Version ${revision.version}</h4>
                <span>${new Date(revision.created_at).toLocaleDateString()}</span>
            </div>
            <div class="version-meta">
                <div class="meta-item">
                    <span class="meta-label">Created by:</span>
                    <span class="meta-value">${revision.created_by.username}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Draft:</span>
                    <span class="meta-value">${revision.draft ? 'Yes' : 'No'}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Multiplayer Count:</span>
                    <span class="meta-value">${revision.stats.multiplayer_count}</span>
                </div>
            </div>
        `;
        
        tabContent.appendChild(versionCard);
    }
}

async function displayPrompts() {
    tabContent.innerHTML = '<h3>Prompt History</h3>';
    
    const sortedRevisions = [...currentRevisions].sort((a, b) => a.project_revision.version - b.project_revision.version);

    if (sortedRevisions.length === 0) {
        tabContent.innerHTML += '<p>No versions with prompts found for this project.</p>';
        return;
    }

    for (const { site, project_revision: revision } of sortedRevisions) {
        if (site && site.prompt && site.prompt.text) {
            const versionCard = document.createElement('div');
            versionCard.className = 'version-card';
            
            versionCard.innerHTML = `
                <div class="version-header">
                    <h4 class="version-number">Version ${revision.version}</h4>
                    <span>${new Date(revision.created_at).toLocaleDateString()}</span>
                </div>
                <div class="version-meta">
                    <div class="meta-item">
                        <span class="meta-label">Model:</span>
                        <span class="meta-value">${site.model || 'Unknown'}</span>
                    </div>
                </div>
                <h5>Prompt:</h5>
                <div class="prompt-history">${site.prompt.text}</div>
            `;
            
            tabContent.appendChild(versionCard);
        }
    }

    if (tabContent.children.length <= 1) { // Only h3 is present
        tabContent.innerHTML += '<p>No versions with prompts found for this project.</p>';
    }
}

async function displayChangelog() {
    tabContent.innerHTML = '<h3>Changelog</h3>';

    const sortedRevisions = [...currentRevisions].sort((a, b) => b.project_revision.version - a.project_revision.version);

    if (sortedRevisions.length === 0) {
        tabContent.innerHTML += '<p>No changes found for this project.</p>';
        return;
    }
    
    const changelogContainer = document.createElement('div');
    changelogContainer.className = 'changelog-container';

    let lastPromptText = null;

    for (const { site, project_revision: revision } of sortedRevisions) {
        const promptText = site?.prompt?.text || 'No prompt for this version.';
        const model = site?.model || 'N/A';
        const date = new Date(revision.created_at).toLocaleString();

        let promptDiffHtml = '';
        if (lastPromptText) {
            promptDiffHtml = `<div class="prompt-diff">${getDiff(lastPromptText, promptText)}</div>`;
        } else {
            promptDiffHtml = `<div class="prompt-diff">${getDiff('', promptText)}</div>`;
        }

        const changelogItem = document.createElement('div');
        changelogItem.className = 'changelog-item';
        changelogItem.innerHTML = `
            <div class="changelog-header">
                <span class="version-number">Version ${revision.version}</span>
                <span class="changelog-date">${date}</span>
                <span class="meta-value">Model: ${model}</span>
            </div>
            ${promptDiffHtml}
        `;
        changelogContainer.appendChild(changelogItem);
        
        lastPromptText = promptText;
    }

    tabContent.appendChild(changelogContainer);
}

function getDiff(oldStr, newStr) {
    // Basic diff for demonstration
    const oldLines = oldStr.split('\n');
    const newLines = newStr.split('\n');
    let html = '';
    
    const maxLines = Math.max(oldLines.length, newLines.length);
    for (let i = 0; i < maxLines; i++) {
        const oldLine = oldLines[i];
        const newLine = newLines[i];

        if (oldLine !== undefined && newLine === undefined) {
            html += `<span class="diff-del">- ${escapeHtml(oldLine)}</span>\n`;
        } else if (oldLine === undefined && newLine !== undefined) {
            html += `<span class="diff-add">+ ${escapeHtml(newLine)}</span>\n`;
        } else if (oldLine !== newLine) {
             html += `<span class="diff-del">- ${escapeHtml(oldLine)}</span>\n`;
             html += `<span class="diff-add">+ ${escapeHtml(newLine)}</span>\n`;
        } else {
            html += `  ${escapeHtml(newLine)}\n`;
        }
    }
    return `<pre>${html}</pre>`;
}

function escapeHtml(str) {
    if (!str) return '';
    return str
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

async function displayAssets() {
    tabContent.innerHTML = '<h3>Project Assets</h3>';
    
    try {
        const projectId = currentProject.project.id;
        const version = currentProject.project.current_version;

        if (!version) {
             tabContent.innerHTML += '<p>This project has no posted versions to check for assets.</p>';
            return;
        }

        const assetsData = await getAssets(projectId, version);
        const assets = assetsData.assets;
        
        if (assets.length === 0) {
            tabContent.innerHTML += '<p>No assets found for the current version of this project.</p>';
            return;
        }
        
        const assetGrid = document.createElement('div');
        assetGrid.className = 'asset-grid';
        
        for (const asset of assets) {
            const assetItem = document.createElement('div');
            assetItem.className = 'asset-item';
            
            const assetUrl = `/api/v1/projects/${projectId}/revisions/${version}/assets/${asset.path}/content`;

            const isImage = asset.content_type.startsWith('image/');

            assetItem.innerHTML = `
                ${isImage ? `<img src="${assetUrl}" alt="${asset.path}" />` : `<div class="file-icon">📄</div>`}
                <div>${asset.path}</div>
                <div class="meta-label">${asset.content_type}</div>
            `;
            
            assetGrid.appendChild(assetItem);
        }
        
        tabContent.appendChild(assetGrid);
    } catch (err) {
        console.error("Error loading assets:", err);
        tabContent.innerHTML += `<p>Error loading assets. ${err.message}</p>`;
    }
}

function calculateModelUsageAndCost(revisions) {
    const modelCosts = {
        'kimi-k2': 0,
        'gemini-2.5-pro': 100,
        'gpt-5': 100,
        'sonnet-4': 500,
        'sonnet-4-thinking': 800,
        'gemini-2.5-flash-thinking': 0, // Added free model
        'gpt-5-mini': 0, // Added free model
        'gemini-flash-thinking': 0,
        'sonnet-3.7': 100,
        'gpt-4.1': 100,
        'sonnet-3.7-thinking': 200,
        // Other models default to 0 credits
    };

    const deprecatedModels = new Set(['sonnet-3.7', 'gpt-4.1', 'haiku', 'gemini-flash', 'sonnet-3.7-thinking']);
    
    let totalCost = 0;
    const modelUsage = {};

    for (const { site } of revisions) {
        if (site && site.model) {
            const model = site.model;
            if (modelUsage[model]) {
                modelUsage[model]++;
            } else {
                modelUsage[model] = 1;
            }
            totalCost += modelCosts[model] || 0;
        }
    }
    
    const uniqueModels = Object.keys(modelUsage);
    
    // Build per-model cost and percentage info for visualization
    const perModel = {};
    const totalUses = Object.values(modelUsage).reduce((s, v) => s + v, 0) || 1;
    for (const m of uniqueModels) {
        const uses = modelUsage[m];
        const costPerUse = modelCosts[m] || 0;
        const cost = costPerUse * uses;
        perModel[m] = {
            uses,
            cost: cost,
            percent: Math.round((uses / totalUses) * 100),
            costPercent: totalCost > 0 ? Math.round((cost / totalCost) * 100) : 0
        };
    }
    
    return { uniqueModels, totalCost, modelUsage, perModel, totalUses, deprecatedModels };
}

function showLoading() {
    loading.classList.remove('hidden');
}

function hideLoading() {
    loading.classList.add('hidden');
}

function showError(message) {
    error.textContent = message;
    error.classList.remove('hidden');
}

function hideError() {
    error.classList.add('hidden');
}

function showResults() {
    results.classList.remove('hidden');
}

function hideResults() {
    results.classList.add('hidden');
}