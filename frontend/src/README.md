# src/

## Cấu trúc thư mục Frontend

```
src/
├── api/             ← Axios instance + tất cả hàm gọi API
├── assets/          ← Hình ảnh, icons tĩnh
├── components/      ← UI components tái sử dụng
│   ├── common/      ← Button, Modal, Spinner, Badge...
│   ├── layout/      ← Navbar, Footer, Sidebar
│   └── lot/         ← LotCard, LotGrid, LotDetail...
├── context/         ← React Context (Auth, Wallet)
├── hooks/           ← Custom hooks
├── pages/           ← Màn hình chính (1 file = 1 route)
├── utils/           ← Helper functions
└── main.jsx         ← Entry point
```
