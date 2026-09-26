// src/hooks/useMetaMask.js
import { useState, useEffect } from 'react';

export const useMetaMask = () => {
  const [account, setAccount] = useState(null);
  const [error, setError] = useState('');

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const connectWallet = async () => {
    if (typeof window.ethereum !== 'undefined') {
      try {
        const accounts = await window.ethereum.request({
          method: 'eth_requestAccounts',
        });
        setAccount(accounts[0]);
        setError('');
      } catch {
        // Đã bỏ tham số (err) ở đây để tránh lỗi ESLint
        setError('Bạn đã từ chối kết nối ví.');
      }
    } else {
      setError('Vui lòng cài đặt tiện ích MetaMask!');
      alert('Vui lòng cài đặt trình duyệt MetaMask extension để tiếp tục!');
    }
  };

  useEffect(() => {
    if (typeof window.ethereum !== 'undefined') {
      window.ethereum.request({ method: 'eth_accounts' })
        .then((accounts) => {
          if (accounts.length > 0) setAccount(accounts[0]);
        })
        .catch(console.error);

      const handleAccountsChanged = (accounts) => {
        if (accounts.length > 0) {
          setAccount(accounts[0]);
        } else {
          setAccount(null);
        }
      };

      window.ethereum.on('accountsChanged', handleAccountsChanged);

      return () => {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      };
    }
  }, []);

  return { account, connectWallet, formatAddress, error };
};