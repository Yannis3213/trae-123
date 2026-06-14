import { useState, useRef, useEffect } from "react";
import { useAuth, type UserRole } from "~/utils/hooks/useAuth";

const ROLE_OPTIONS: { value: UserRole; label: string; description: string }[] = [
  { value: "front_desk", label: "前台", description: "访客预约登记" },
  { value: "security", label: "安保", description: "过程核验" },
  { value: "manager", label: "管理员", description: "复核归档" },
];

interface RoleSwitcherProps {
  onRoleChange?: (role: UserRole) => void;
}

export function RoleSwitcher({ onRoleChange }: RoleSwitcherProps) {
  const { currentRole, switchRole } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentOption = ROLE_OPTIONS.find((opt) => opt.value === currentRole);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleRoleSelect = (role: UserRole) => {
    switchRole(role);
    onRoleChange?.(role);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 transition-colors"
      >
        <span className="w-2 h-2 rounded-full bg-primary-500"></span>
        <span className="font-medium text-gray-700">{currentOption?.label || "切换角色"}</span>
        <svg
          className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-200 rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="py-1">
            {ROLE_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => handleRoleSelect(option.value)}
                className={`w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors ${
                  currentRole === option.value ? "bg-primary-50 border-l-4 border-primary-500" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      currentRole === option.value ? "bg-primary-500" : "bg-gray-300"
                    }`}
                  ></span>
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        currentRole === option.value ? "text-primary-700" : "text-gray-900"
                      }`}
                    >
                      {option.label}
                    </div>
                    <div className="text-xs text-gray-500">{option.description}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
