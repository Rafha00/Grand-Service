import { Link } from "react-router-dom"

const address = "123 Sukhumvit Rd., Khlong Toei, Bangkok 10110"
const email = "service@grandservice.example"
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`

const menuLinks = [
  { to: "/", label: "Home" },
  { to: "/product", label: "Product" },
  { to: "/about", label: "About" },
]

const supportLinks = [
  { to: "/booking-history", label: "Booking History" },
  { to: "/profile", label: "My Account" },
]

const linkClass = "w-fit hover:text-red-300 transition-colors"
const headingClass = "text-xs font-medium tracking-wider uppercase text-gray-500 mb-1"

export default function Footer() {
  return (
    <footer className="bg-[#0B0B0C] text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 md:px-16 py-16 grid gap-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1fr_0.8fr_1.2fr_1.2fr_1.2fr]">
        <div>
          <Link to="/" className="text-2xl font-serif font-bold tracking-widest hover:text-red-300 transition-colors">
            GRAND SERVICE
          </Link>
        </div>

        <nav className="flex flex-col gap-3 text-sm font-medium tracking-wider uppercase">
          <h3 className={headingClass}>Menu</h3>
          {menuLinks.map((l) => (
            <Link key={l.to} to={l.to} className={linkClass}>
              {l.label}
            </Link>
          ))}
        </nav>

        <nav className="flex flex-col gap-3 text-sm font-light text-gray-300">
          <h3 className={headingClass}>Support</h3>
          {supportLinks.map((l) => (
            <Link key={l.to} to={l.to} className={linkClass}>
              {l.label}
            </Link>
          ))}
          <a href={`mailto:${email}`} className={`${linkClass} flex items-center gap-2`}>
            <i className="fa-regular fa-envelope" />
            {email}
          </a>
        </nav>

        <div className="flex flex-col gap-3 text-sm font-light text-gray-300">
          <h3 className={headingClass}>Contact</h3>
          <p className="leading-relaxed">{address}</p>
          <a href="tel:021234567" className={`${linkClass} flex items-center gap-2`}>
            <i className="fa-solid fa-phone" />
            02-123-4567
          </a>
          <p>Mon – Sat, 08:00 – 17:00</p>
        </div>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="relative block overflow-hidden rounded-2xl border border-white/10 aspect-[4/3] hover:border-red-300 transition-colors"
          aria-label="Open in Google Maps"
        >
          <iframe
            title="Grand Service location"
            src={mapsEmbed}
            loading="lazy"
            className="w-full h-full grayscale brightness-110 contrast-90 pointer-events-none"
          />
          {/* หมุดสีแดงทับหมุดเดิมของ Google ตรงกลางแผนที่ */}
          <svg
            viewBox="0 0 24 36"
            className="absolute left-1/2 top-1/2 w-7 h-10 -translate-x-1/2 -translate-y-full drop-shadow-md pointer-events-none"
            aria-hidden="true"
          >
            <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 24 12 24s12-15 12-24C24 5.4 18.6 0 12 0z" fill="#DC2626" />
            <circle cx="12" cy="12" r="4.5" fill="#fff" />
          </svg>
        </a>
      </div>

      <div className="border-t border-white/10">
        <p className="max-w-7xl mx-auto px-6 md:px-16 py-6 text-xs text-gray-500">
          © {new Date().getFullYear()} Grand Service
        </p>
      </div>
    </footer>
  )
}
