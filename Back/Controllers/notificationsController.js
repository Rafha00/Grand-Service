import { bookingDb as supabase } from '../Config/db.js';

// ตาราง booking.Notifications ไม่ผูก foreign key กับ Profiles (Database per Service: ข้าม service ไม่ผูก FK)
// จึงบันทึก user_id ได้ตรงๆ ไม่ต้องซิงก์ข้อมูลผู้ใช้จาก auth_svc มาเก็บซ้ำ

// ดึงรายการแจ้งเตือน (เช็กสิทธิ์เจ้าของบัญชี ป้องกัน IDOR)
export const getUserNotifications = async (req, res) => {
  try {
    const loggedInUserId = req.user?.id;
    const requestedId = req.params.customerId;

    if (!loggedInUserId || loggedInUserId !== requestedId) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูลแจ้งเตือนของผู้อื่น' });
    }

    const { data, error } = await supabase
      .from('Notifications')
      .select('*')
      .eq('user_id', loggedInUserId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// อัปเดตสถานะเป็น "อ่านแล้ว" (ทีละรายการ เฉพาะของตัวเอง)
export const markAsRead = async (req, res) => {
  try {
    const loggedInUserId = req.user?.id;
    const { id } = req.params;

    if (!loggedInUserId) {
      return res.status(401).json({ success: false, message: 'กรุณาเข้าสู่ระบบ' });
    }

    const { data, error } = await supabase
      .from('Notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', loggedInUserId)
      .select();

    if (error) throw error;
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// อัปเดตสถานะเป็น "อ่านแล้วทั้งหมด" (เฉพาะของตัวเอง)
export const markAllAsRead = async (req, res) => {
  try {
    const loggedInUserId = req.user?.id;
    const requestedId = req.params.customerId;

    if (!loggedInUserId || loggedInUserId !== requestedId) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์แก้ไขข้อมูลของผู้อื่น' });
    }

    const { data, error } = await supabase
      .from('Notifications')
      .update({ is_read: true })
      .eq('user_id', loggedInUserId)
      .eq('is_read', false)
      .select();

    if (error) throw error;
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

// สร้างการแจ้งเตือนใหม่ (เรียกใช้ภายใน Backend เท่านั้น)
export const createNotification = async ({ userId, title, message, type = 'info' }) => {
  const { data, error } = await supabase
    .from('Notifications')
    .insert([{
      user_id: userId,
      title,
      message,
      type,
      is_read: false
    }])
    .select();

  if (error) {
    console.error('❌ Error creating notification:', error.message);
    throw error;
  }
  return data;
};