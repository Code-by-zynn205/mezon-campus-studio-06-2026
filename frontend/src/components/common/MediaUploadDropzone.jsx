// src/components/common/MediaUploadDropzone.jsx
import { useState, useRef, useEffect } from 'react';

const MediaUploadDropzone = ({ 
  onFilesChange, 
  maxFiles = 5, 
  maxImageSizeMB = 5, 
  maxVideoSizeMB = 50 
}) => {
  const [mediaList, setMediaList] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  // Thu hồi ObjectURL khi component unmount để tránh rò rỉ bộ nhớ (memory leak)
  useEffect(() => {
    return () => {
      mediaList.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, [mediaList]);

  // Định dạng hiển thị dung lượng (KB / MB)
  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Cập nhật danh sách file ra component cha
  const updateParent = (newList) => {
    setMediaList(newList);
    if (onFilesChange) {
      onFilesChange(newList.map((item) => item.file));
    }
  };

  // Kiểm tra và xử lý danh sách file được chọn/kéo thả
  const processFiles = (incomingFiles) => {
    setError('');
    const filesArray = Array.from(incomingFiles);

    // Kiểm tra giới hạn tổng số lượng file
    if (mediaList.length + filesArray.length > maxFiles) {
      setError(`Bạn chỉ được tải lên tối đa ${maxFiles} file.`);
      return;
    }

    const validMedia = [];

    for (const file of filesArray) {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');

      // Kiểm tra định dạng
      if (!isImage && !isVideo) {
        setError(`File "${file.name}" không hợp lệ. Chỉ chấp nhận định dạng hình ảnh hoặc video.`);
        continue;
      }

      // Kiểm tra dung lượng Hình ảnh
      if (isImage && file.size > maxImageSizeMB * 1024 * 1024) {
        setError(`Ảnh "${file.name}" vượt quá giới hạn ${maxImageSizeMB}MB.`);
        continue;
      }

      // Kiểm tra dung lượng Video
      if (isVideo && file.size > maxVideoSizeMB * 1024 * 1024) {
        setError(`Video "${file.name}" vượt quá giới hạn ${maxVideoSizeMB}MB.`);
        continue;
      }

      // Tạo đường dẫn Preview
      const previewUrl = URL.createObjectURL(file);

      validMedia.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        name: file.name,
        size: file.size,
        type: isImage ? 'image' : 'video',
        previewUrl,
      });
    }

    if (validMedia.length > 0) {
      updateParent([...mediaList, ...validMedia]);
    }
  };

  // Sự kiện chọn file qua nút bấm
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
      e.target.value = ''; // Reset input để có thể chọn lại file cùng tên nếu cần
    }
  };

  // Sự kiện Drag & Drop
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  // Xóa một file khỏi danh sách xem trước
  const handleRemoveItem = (idToRemove) => {
    const targetItem = mediaList.find((item) => item.id === idToRemove);
    if (targetItem && targetItem.previewUrl) {
      URL.revokeObjectURL(targetItem.previewUrl);
    }
    const newList = mediaList.filter((item) => item.id !== idToRemove);
    updateParent(newList);
  };

  return (
    <div className="space-y-4">
      
      {/* 1. KHUNG DRAG & DROP */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10 scale-[1.01]'
            : 'border-gray-800 hover:border-gray-600 bg-gray-950/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Icon minh họa */}
        <div className="w-14 h-14 mb-3 rounded-full bg-gray-900 border border-gray-800 flex items-center justify-center text-blue-400 text-2xl font-bold shadow-md">
          +
        </div>

        <p className="text-sm font-medium text-gray-200">
          Kéo thả Hình ảnh / Video vào đây hoặc{' '}
          <span className="text-blue-400 underline">chọn từ máy tính</span>
        </p>

        <p className="text-xs text-gray-500 mt-1">
          Hỗ trợ JPG, PNG, GIF, MP4, WEBM (Ảnh tối đa {maxImageSizeMB}MB, Video tối đa {maxVideoSizeMB}MB)
        </p>
      </div>

      {/* 2. THÔNG BÁO LỖI */}
      {error && (
        <div className="p-3 bg-red-900/30 border border-red-500/50 rounded-lg text-red-400 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-red-300 hover:text-white font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* 3. LƯỚI XEM TRƯỚC (PREVIEW GRID) */}
      {mediaList.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Đã chọn ({mediaList.length}/{maxFiles} file)</span>
            <button
              type="button"
              onClick={() => updateParent([])}
              className="text-red-400 hover:text-red-300 transition-colors underline"
            >
              Xóa tất cả
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {mediaList.map((item) => (
              <div
                key={item.id}
                className="group relative bg-gray-900 border border-gray-800 rounded-xl overflow-hidden shadow-lg flex flex-col"
              >
                {/* Khu vực hiển thị ảnh hoặc video preview */}
                <div className="relative aspect-video bg-gray-950 flex items-center justify-center overflow-hidden">
                  {item.type === 'image' ? (
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <video
                      src={item.previewUrl}
                      className="w-full h-full object-cover"
                      controls={false}
                      muted
                      onMouseOver={(e) => e.target.play()}
                      onMouseOut={(e) => {
                        e.target.pause();
                        e.target.currentTime = 0;
                      }}
                    />
                  )}

                  {/* Huy hiệu loại Media */}
                  <span
                    className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded uppercase backdrop-blur-md ${
                      item.type === 'image'
                        ? 'bg-blue-600/80 text-white'
                        : 'bg-orange-600/80 text-white'
                    }`}
                  >
                    {item.type === 'image' ? 'Ảnh' : 'Video'}
                  </span>

                  {/* Nút xóa item */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveItem(item.id);
                    }}
                    className="absolute top-2 right-2 w-6 h-6 bg-black/70 hover:bg-red-600 text-white rounded-full flex items-center justify-center text-xs font-bold transition-colors opacity-80 hover:opacity-100"
                    title="Xóa file này"
                  >
                    ✕
                  </button>
                </div>

                {/* Thông tin tên file và dung lượng */}
                <div className="p-2.5 bg-gray-900/90 border-t border-gray-800 flex flex-col justify-between flex-1">
                  <p
                    className="text-xs font-medium text-gray-200 truncate"
                    title={item.name}
                  >
                    {item.name}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5 font-mono">
                    {formatFileSize(item.size)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};

export default MediaUploadDropzone;