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
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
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
    if (typeof projectId === 'string') {
        return makeRequest(`/projects/${projectId}/revisions`);
    } else if (projectId.username && projectId.slug) {
        return makeRequest(`/users/${projectId.username}/slugs/${projectId.slug}/revisions`);
    }
    throw new Error('Invalid project ID format');
}

export async function getProjectRevision(projectId, version) {
    if (typeof projectId === 'string') {
        return makeRequest(`/projects/${projectId}/revisions/${version}`);
    } else if (projectId.username && projectId.slug) {
        return makeRequest(`/users/${projectId.username}/slugs/${projectId.slug}/revisions/${version}`);
    }
    throw new Error('Invalid project ID format');
}

export async function getAssets(projectId, version) {
    if (typeof projectId === 'string') {
        return makeRequest(`/projects/${projectId}/revisions/${version}/assets`);
    } else if (projectId.username && projectId.slug) {
        return makeRequest(`/users/${projectId.username}/slugs/${projectId.slug}/revisions/${version}/assets`);
    }
    throw new Error('Invalid project ID format');
}

export async function getUser(username) {
    return makeRequest(`/users/${username}`);
}

