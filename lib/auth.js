export function requireAuth(req, res, next) {
  return req.session?.user
    ? next()
    : res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
    }

    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์ดำเนินการ' });
    }

    return next();
  };
}
