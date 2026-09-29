// src/api/user.api.js
import api from './axiosInstance';

export const getProfile = () => api.get('/api/users/profile');
export const updateProfile = (data) => api.post('/api/users/profile', data);
export const registerBuyer = (data) => api.post('/api/users/register-buyer', data);
export const registerFarmer = (data) => api.post('/api/users/register-farmer', data);
