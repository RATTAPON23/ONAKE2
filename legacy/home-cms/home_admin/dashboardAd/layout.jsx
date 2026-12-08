"use client"

export default function dashboardAdLayout({children}){
    return (
        <div className="flex">
            <div className="flex-1">
                <main className="p-4">{children}</main>
            </div>
        </div>
    );
}