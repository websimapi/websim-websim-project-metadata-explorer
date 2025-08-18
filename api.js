const API_BASE = '/api/v1';

async function makeRequest(endpoint, options = {}) {
    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers
        }
    });
    
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return response.json();
}

export async function getProject(projectId) {
    if (typeof projectId === 'string') {
        return makeRequest(`/projects/${projectId}`);
    } else if (projectId.username && projectId.slug) {
        return makeRequest(`/users/${projectId.username}/slugs/${projectId.slug}`);
    }
    throw new Error('Invalid project ID format');
}

export async function getProjectRevisions(projectId) {
    return makeRequest(`/projects/${projectId}/revisions`);
}

export async function getProjectRevision(projectId, version) {
    return makeRequest(`/projects/${projectId}/revisions/${version}`);
}

export async function getAssets(projectId, version) {
    return makeRequest(`/projects/${projectId}/revisions/${version}/assets`);
}

export async function getUser(username) {
    return makeRequest(`/users/${username}`);
}

