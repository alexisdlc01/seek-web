import React from "react";

export default function ActivationSent() {
    return (
        <div className="min-h-screen bg-sk-bg flex items-center justify-center px-4">
            <div className="w-full max-w-md rounded-2xl bg-sk-card p-8 space-y-6 border border-sk-border">
                {/* Heading */}
                <h1 className="text-center font-display text-2xl font-semibold text-sk-text">
                    Activation email sent
                </h1>
                <p className="text-center text-sk-text2">
                    An activation email has been sent to your email address. Please check your inbox and follow the instructions to activate your account.
                </p>
                
            </div>
        </div>
    );
}
