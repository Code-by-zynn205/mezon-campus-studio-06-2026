// src/components/layout/Footer.jsx
import { Link } from "react-router-dom";

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className="relative z-10 mt-auto overflow-hidden text-sky-100"
      style={{
        background:
          "radial-gradient(ellipse 75% 55% at 20% 25%, rgba(14, 165, 233, 0.16), transparent 60%), linear-gradient(180deg, #042540 0%, #021426 65%, #010b16 100%)",
      }}
    >
      {/* Multi-layer Rolling Ocean Surface Divider */}
      <div className="pointer-events-none relative w-full overflow-hidden leading-none">
        <svg
          viewBox="0 0 1440 72"
          fill="none"
          preserveAspectRatio="none"
          className="h-10 w-full sm:h-14"
        >
          <path
            d="M0,0 L1440,0 L1440,38 C1220,72 960,8 710,38 C450,68 220,10 0,44 Z"
            fill="#d6f1fd"
          />
          <path
            d="M0,22 C260,64 520,6 780,36 C1040,66 1260,18 1440,34 L1440,0 L0,0 Z"
            fill="rgba(186, 230, 253, 0.45)"
          />
        </svg>
      </div>

      {/* Ambient Abyssal Bubbles */}
      <span
        aria-hidden="true"
        className="ocean-bubble-dark absolute left-[7%] top-20 h-7 w-7 opacity-60"
      />
      <span
        aria-hidden="true"
        style={{ animationDelay: "1.6s" }}
        className="ocean-bubble-dark absolute left-[9%] top-12 h-3.5 w-3.5 opacity-50"
      />
      <span
        aria-hidden="true"
        style={{ animationDelay: "2.4s" }}
        className="ocean-bubble-dark absolute right-[11%] top-24 h-9 w-9 opacity-50"
      />
      <span
        aria-hidden="true"
        style={{ animationDelay: "0.9s" }}
        className="ocean-bubble-dark absolute right-[9%] top-14 h-4 w-4 opacity-45"
      />

      <div className="relative mx-auto max-w-[1640px] px-4 py-12 sm:px-7 lg:px-10">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          {/* Brand */}
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-3"
              aria-label="ShrimpChain Mezon - Trang chủ"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-[14px_20px_14px_18px] bg-gradient-to-br from-sky-400 via-cyan-500 to-teal-500 text-white shadow-md shadow-cyan-500/20">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M5 12C8 7 14 6.5 19 10C16 13 11 14 5 12Z"
                    fill="white"
                  />
                  <path
                    d="M3 16.8C6 14.6 9 14.8 11.8 16.8C14.6 18.8 17.5 18.5 21 15.6"
                    stroke="rgba(255,255,255,0.75)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="font-editorial text-xl font-bold tracking-tight text-white">
                Shrimp<span className="italic font-semibold text-cyan-300">Chain</span>
              </span>
            </Link>
            <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-sky-200/75">
              Hải trình thương mại thủy sản B2B nơi từng lô tôm thương phẩm và
              đàn giống Post-Larvae được định lượng dưới ống kính thị giác máy
              tính, niêm phong IPFS và bảo chứng bởi hợp đồng ký quỹ thông minh.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <p className="font-editorial text-base italic text-cyan-200">
              Hải đồ điều hướng
            </p>
            <ul className="mt-3 space-y-2.5 text-xs text-sky-200/80">
              <li>
                <Link to="/" className="transition hover:text-cyan-200">
                  Trang chủ Đại dương
                </Link>
              </li>
              <li>
                <Link to="/marketplace" className="transition hover:text-cyan-200">
                  Vịnh Giao dịch Lô hàng (Marketplace)
                </Link>
              </li>
              <li>
                <Link to="/profile" className="transition hover:text-cyan-200">
                  Hồ sơ &amp; Neo ví MetaMask
                </Link>
              </li>
            </ul>
          </div>

          {/* Tech badges */}
          <div>
            <p className="font-editorial text-base italic text-cyan-200">
              Tầng công nghệ ngầm
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full border border-cyan-300/25 bg-cyan-400/8 px-3.5 py-1 font-mono text-sky-100">
                YOLO11s · ByteTrack
              </span>
              <span className="rounded-full border border-cyan-300/25 bg-cyan-400/8 px-3.5 py-1 font-mono text-sky-100">
                Pinata IPFS CID
              </span>
              <span className="rounded-full border border-cyan-300/25 bg-cyan-400/8 px-3.5 py-1 font-mono text-sky-100">
                Solidity Escrow
              </span>
              <span className="rounded-full border border-cyan-300/25 bg-cyan-400/8 px-3.5 py-1 font-mono text-sky-100">
                Neon Cloud DB
              </span>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-sky-800/45 pt-5 text-[11px] text-sky-300/65 sm:flex-row">
          <span>
            © {currentYear} ShrimpChain · Mezon Campus Studio.
          </span>
          <span className="font-editorial italic text-sky-200/80">
            Minh bạch từ vùng nuôi ven biển đến cảng xuất khẩu quốc tế
          </span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
