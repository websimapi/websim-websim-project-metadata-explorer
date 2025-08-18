import { getProjectById, getProjectBySlug, getProjectRevisions, getProjectRevision, getAssets } from './api.js';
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
        const revisions = await getProjectRevisions(actualProjectId);
        
        currentProject = projectData;
        currentRevisions = revisions.data;
        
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
        case 'assets':
            await displayAssets();
            break;
    }
}

async function displayOverview() {
    const { project, project_revision, site } = currentProject;
    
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
                    <span class="meta-value">${project.current_version}</span>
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
            
            ${site ? `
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
            ` : ''}
        </div>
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
    
    // Sort revisions from oldest to newest to show history chronologically
    const sortedRevisions = [...currentRevisions].sort((a, b) => a.project_revision.version - b.project_revision.version);

    for (const { project_revision: revision } of sortedRevisions) {
        // We need the actual project ID, not the slug object
        const projectId = currentProject.project.id;
        const revisionDetails = await getProjectRevision(projectId, revision.version);
        
        if (revisionDetails.site && revisionDetails.site.prompt && revisionDetails.site.prompt.text) {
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
                        <span class="meta-value">${revisionDetails.site.model || 'Unknown'}</span>
                    </div>
                </div>
                <h5>Prompt:</h5>
                <div class="prompt-history">${revisionDetails.site.prompt.text}</div>
            `;
            
            tabContent.appendChild(versionCard);
        }
    }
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