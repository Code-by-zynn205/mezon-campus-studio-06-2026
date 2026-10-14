// src/components/common/ReviewOrderModal.jsx
import { useState } from "react";
import { StarIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";
import { createReview } from "../../api/review.api";

const ReviewOrderModal = ({ isOpen, onClose, order, onSuccess }) => {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !order) return null;

  const isEligibleToReview =
    order.order_status === "COMPLETED" && !order.reviewed && !order.review;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!isEligibleToReview) {
      setError("Đơn hàng chưa hoàn thành hoặc đã được đánh giá trước đó.");
      return;
    }

    if (comment.trim().length < 10) {
      setError("Vui lòng nhập nhận xét ít nhất 10 ký tự để chia sẻ trải nghiệm.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        order_id: Number(order.id),
        rating,
        comment: comment.trim(),
      };

      const res = await createReview(payload);
      const created =
        res.data?.data?.review ?? res.data?.review ?? res.data?.data ?? payload;

      if (onSuccess) {
        onSuccess(order.id, created);
      }
      setComment("");
      setRating(5);
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Không thể gửi đánh giá. Vui lòng thử lại sau.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const ratingLabels = {
    1: "Rất tệ",
    2: "Không hài lòng",
    3: "Bình thường",
    4: "Hài lòng",
    5: "Tuyệt vời",
  };

  const activeStar = hoverRating || rating;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-float)]">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Đánh giá lô hàng đã nhận
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Đóng góp nhận xét thực tế để minh bạch hóa giao dịch trên sàn
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="my-4 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-bold text-sky-600">
              {order.order_code || `ORD-${order.id}`}
            </span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              COMPLETED
            </span>
          </div>
          <p className="truncate text-sm font-semibold text-slate-900">
            {order.title}
          </p>
          <p className="text-xs text-slate-500">
            Người bán:{" "}
            <strong className="text-slate-700">{order.farmer_name}</strong>
          </p>
        </div>

        {!isEligibleToReview ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-800">
            Chỉ những đơn hàng đã hoàn tất (COMPLETED) và chưa đánh giá mới có thể gửi nhận xét.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2 text-center">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                Mức độ hài lòng
              </label>
              <div
                className="flex items-center justify-center gap-1.5"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    id={`review-star-${star}`}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all ${
                      star <= activeStar
                        ? "scale-105 bg-amber-400 text-white shadow-sm"
                        : "bg-slate-100 text-slate-300 hover:bg-slate-200"
                    }`}
                  >
                    {star <= activeStar ? (
                      <StarSolid className="h-5 w-5" />
                    ) : (
                      <StarIcon className="h-5 w-5" />
                    )}
                  </button>
                ))}
              </div>
              <p className="min-h-[20px] text-sm font-medium text-amber-600">
                {ratingLabels[activeStar]}
              </p>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="review-comment"
                  className="text-sm font-semibold text-slate-700"
                >
                  Nhận xét chi tiết <span className="text-red-500">*</span>
                </label>
                <span className="font-mono text-[11px] text-slate-400">
                  {comment.length}/500
                </span>
              </div>
              <textarea
                id="review-comment"
                rows={3}
                maxLength={500}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Chia sẻ trải nghiệm về kích cỡ con/kg thực tế, độ đồng đều so với phân tích AI, quy cách đóng gói và vận chuyển..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-3 focus:ring-sky-100"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </p>
            )}

            <div className="flex gap-3 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                id="review-submit-btn"
                disabled={isSubmitting || !comment.trim()}
                className="btn-primary flex-1 justify-center"
              >
                {isSubmitting ? "Đang gửi..." : "Gửi đánh giá"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ReviewOrderModal;
