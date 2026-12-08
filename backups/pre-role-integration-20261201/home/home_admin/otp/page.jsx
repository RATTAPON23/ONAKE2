"use client";

import { useState } from "react";
import { OTPInput, OTPInputContext } from "input-otp";

export default function OtpInput() {
  const [otp, setOtp] = useState("");

  return (
    <div className="flex flex-col items-center mt-40">
      <OTPInput
        maxLength={6}
        value={otp}
        onChange={setOtp}
        inputMode="numeric"
        containerClassName="flex gap-2"
      >
        <OTPInputContext.Consumer>
          {(context) => (
            <>
              {context.slots.map((slot, index) => (
                <div
                  key={index}
                  className={`
                    flex h-12 w-12 items-center justify-center
                    rounded-xl border-2 text-xl font-bold
                    transition-all
                    ${
                      slot.isActive
                        ? "border-blue-500 ring-4 ring-blue-100"
                        : "border-slate-200"
                    }
                  `}
                >
                  {slot.char || (
                    <span className="text-slate-300">•</span>
                  )}
                </div>
              ))}
            </>
          )}
        </OTPInputContext.Consumer>
      </OTPInput>

      <p className="mt-4 text-sm text-slate-400">
        กรุณากรอกรหัส OTP 6 หลัก
      </p>
    </div>
  );
}