"use client";

export default function HomepageLayout({ children }) {

  return (
    <>
      <div className="flex">
        <div className="flex-1">
          <main className="p-2 h-20">{children}</main>
        </div>
      </div>
    </>
  );
}
