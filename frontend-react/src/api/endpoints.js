import apiClient, { cleanParams } from './client';

const unwrap = (promise) => promise.then((res) => res.data.data);

// Auth & Profile
export const authApi = {
  login: (payload) => unwrap(apiClient.post('/auth/login', payload)),
  register: (payload) => unwrap(apiClient.post('/auth/register', payload)),
  me: () => unwrap(apiClient.get('/auth/me')),
  logout: () => unwrap(apiClient.post('/auth/logout', {})),
  updateProfile: (payload) => unwrap(apiClient.patch('/auth/profile', payload)),
  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return unwrap(
      apiClient.post('/auth/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    );
  },
  changePassword: (payload) => unwrap(apiClient.post('/auth/change-password', payload)),
};

// Dashboard
export const dashboardApi = {
  summary: () => unwrap(apiClient.get('/dashboard/summary')),
};

// Companies (Super Admin)
export const companiesApi = {
  list: (params) => unwrap(apiClient.get('/companies', { params: cleanParams(params) })),
  get: (id) => unwrap(apiClient.get(`/companies/${id}`)),
  create: (payload) => unwrap(apiClient.post('/companies', payload)),
  update: (id, payload) => unwrap(apiClient.patch(`/companies/${id}`, payload)),
  toggleStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/companies/${id}/status`, { is_active: isActive })),
};

// Roles & Permissions
export const rolesApi = {
  catalogue: () => apiClient.get('/permissions').then((res) => res.data.data.modules),
  list: (params) => unwrap(apiClient.get('/roles', { params: cleanParams(params) })),
  create: (payload) => unwrap(apiClient.post('/roles', payload)),
  update: (id, payload) => unwrap(apiClient.patch(`/roles/${id}`, payload)),
  toggleStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/roles/${id}/status`, { is_active: isActive })),
};

// Users
export const usersApi = {
  list: (params) => unwrap(apiClient.get('/users', { params: cleanParams(params) })),
  managers: (excludeUserId) =>
    apiClient
      .get('/users/managers', { params: cleanParams({ exclude_user_id: excludeUserId }) })
      .then((res) => res.data.data.items),
  create: (payload) => unwrap(apiClient.post('/users', payload)),
  update: (id, payload) => unwrap(apiClient.patch(`/users/${id}`, payload)),
  toggleStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/users/${id}/status`, { is_active: isActive })),
  updateOutlets: (id, outletIds) =>
    unwrap(apiClient.put(`/users/${id}/outlets`, { outlet_ids: outletIds })),
};

// Outlets
export const outletsApi = {
  list: (params) => unwrap(apiClient.get('/outlets', { params: cleanParams(params) })),
  create: (payload) => unwrap(apiClient.post('/outlets', payload)),
  update: (id, payload) => unwrap(apiClient.patch(`/outlets/${id}`, payload)),
  toggleStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/outlets/${id}/status`, { is_active: isActive })),
  assignManagers: (id, managerIds) =>
    unwrap(apiClient.put(`/outlets/${id}/managers`, { manager_ids: managerIds })),
};

// Riders
export const ridersApi = {
  list: (params) => unwrap(apiClient.get('/riders', { params: cleanParams(params) })),
  create: (payload) => unwrap(apiClient.post('/riders', payload)),
  update: (id, payload) => unwrap(apiClient.patch(`/riders/${id}`, payload)),
  toggleStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/riders/${id}/status`, { is_active: isActive })),
  updateOutlets: (id, outletIds) =>
    unwrap(apiClient.put(`/riders/${id}/outlets`, { outlet_ids: outletIds })),
};
