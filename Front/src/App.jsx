import './App.css'
import { Routes, Route } from 'react-router-dom'

import ProfilePage from './page/ProfilePage';
import BookingHistoryPage from './page/BookingHistoryPage.jsx';

import LoginPage from './page/LoginPage.jsx'
import RegisterPage from './page/RegisterPage.jsx'
import ForgotPasswordPage from './page/ForgotPasswordPage.jsx'

import Home from './page/Home.jsx'
import About from './page/About.jsx'

import ProductShow from './page/ProductShow.jsx'
import ProductDetail from './page/ProductDetail.jsx'

import AdminRoutes from './admin/AdminRoutes.jsx';

function App() {
  return (
    <div>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/product" element={<ProductShow />} />
        <Route path="/product/:brands" element={<ProductDetail />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/booking-history" element={<BookingHistoryPage />} />
        <Route path="/admin/*" element={<AdminRoutes />} />
      </Routes>
    </div>
  )
}

export default App