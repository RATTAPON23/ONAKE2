"use client"

import React from 'react';


export default function NotFoundPage() {
  return (
    // จัดให้ Content อยู่กึ่งกลางหน้าจอทั้งแนวตั้งและแนวนอน
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center px-6 py-12 text-center font-sans">
      
      {/* ส่วนหัว: ตัวเลข 404 ขนาดใหญ่ */}
      <div className="mb-12">
        <h1 className="text-[12rem] md:text-[18rem] font-extrabold text-blue-600 leading-none tracking-tighter drop-shadow-lg">
          404
        </h1>
        {/* เพิ่มดีเทลน่ารักๆ ด้านล่างตัวเลข */}
        <div className="w-24 h-1 bg-blue-100 rounded-full mx-auto -mt-6"></div>
      </div>

      {/* ส่วนเนื้อหาหลัก */}
      <div className="max-w-2xl">
        <h2 className="text-3xl md:text-5xl font-bold text-gray-900 mb-6 leading-tight">
          ขออภัย! ไม่เจอหน้านี้ที่คุณตามหา
        </h2>
        
        <p className="text-lg md:text-xl text-gray-600 mb-12">
          ดูเหมือนว่า URL ที่คุณเรียกใช้งานอาจจะผิด หรือหน้านี้ถูกย้ายไปที่อื่นแล้ว <br className="hidden md:block" />
          ลองกลับไปตั้งหลักที่หน้าหลักดูก่อนนะครับ
        </p>
      </div>

      {/* ส่วนของปุ่ม (Call to Action) */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* ปุ่มกลับหน้าหลัก */}
        {/* ถ้าใช้ React Router: <Link to="/" className="..."> */}
        <a 
          href="/home/home_admin" 
          className="inline-flex items-center justify-center px-10 py-4 text-base font-medium text-white bg-blue-600 rounded-full shadow-md hover:bg-blue-700 hover:shadow-lg transition-all duration-200 transform hover:-translate-y-0.5"
        >
          <svg 
            className="w-5 h-5 mr-3" 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24" 
            xmlns="http://www.w3.org/2000/svg"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          กลับหน้าหลัก
        </a>
        {/* )} */}
        
        {/* (แถม) ปุ่มสำรอง เช่น รายงานปัญหา หรือค้นหาเพิ่มเติม */}
        <a 
          href="/contact" // หรือ /search
          className="inline-flex items-center justify-center px-10 py-4 text-base font-medium text-gray-700 bg-white border border-gray-300 rounded-full shadow-sm hover:bg-gray-100 hover:text-gray-900 transition-all duration-200"
        >
          <svg 
            className="w-5 h-5 mr-3 text-gray-400" 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24" 
            xmlns="http://www.w3.org/2000/svg"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          ติดต่อสอบถาม
        </a>
      </div>

      {/* Footer เล็กๆ หรือโลโก้แอปของคุณ */}
      <div className="absolute bottom-8 text-sm text-gray-400">
        &copy; 2026 Your App Name. All rights reserved.
      </div>

    </div>
  );
}