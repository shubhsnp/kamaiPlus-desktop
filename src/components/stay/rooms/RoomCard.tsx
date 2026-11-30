'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { useTranslation } from '@/lib/i18n';
import type { Room, RoomType, RoomStatus } from '@/lib/stay/types';
import { 
  BedDouble, 
  User, 
  Sparkles, 
  Wrench, 
  Ban, 
  Calendar, 
  CheckCircle2, 
  Edit2, 
  Receipt,
  DoorOpen,
  ChevronDown,
  Check
} from 'lucide-react';

interface RoomCardProps {
  room: Room;
  roomType?: RoomType;
  currentGuestName?: string;
  onStatusChange: (roomId: string, newStatus: RoomStatus) => void;
  onEdit?: (room: Room) => void;
  onQuickCheckIn?: (room: Room) => void;
  onQuickCheckOut?: (room: Room) => void;
}

export const RoomCard: React.FC<RoomCardProps> = ({
  room,
  roomType,
  currentGuestName,
  onStatusChange,
  onEdit,
  onQuickCheckIn,
  onQuickCheckOut,
}) => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close status menu on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsStatusMenuOpen(false);
      }
    };
    if (isStatusMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isStatusMenuOpen]);

  const getStatusConfig = (status: RoomStatus) => {
    switch (status) {
      case 'available':
        return {
          bg: 'bg-emerald-50/80 border-emerald-200 text-emerald-950',
          badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          dot: 'bg-emerald-500',
          label: isMarathi ? 'उपलब्ध (Free)' : 'Available',
          icon: CheckCircle2,
        };
      case 'occupied':
        return {
          bg: 'bg-rose-50/80 border-rose-200 text-rose-950',
          badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
          dot: 'bg-rose-500',
          label: isMarathi ? 'व्यापलेले (Occupied)' : 'Occupied',
          icon: User,
        };
      case 'reserved':
        return {
          bg: 'bg-amber-50/80 border-amber-200 text-amber-950',
          badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
          dot: 'bg-amber-500',
          label: isMarathi ? 'राखीव (Reserved)' : 'Reserved',
          icon: Calendar,
        };
      case 'cleaning':
        return {
          bg: 'bg-sky-50/80 border-sky-200 text-sky-950',
          badgeBg: 'bg-sky-100 text-sky-800 border-sky-300',
          dot: 'bg-sky-500',
          label: isMarathi ? 'स्वच्छता (Cleaning)' : 'Cleaning',
          icon: Sparkles,
        };
      case 'maintenance':
        return {
          bg: 'bg-slate-100/90 border-slate-300 text-slate-800',
          badgeBg: 'bg-slate-200 text-slate-800 border-slate-300',
          dot: 'bg-slate-500',
          label: isMarathi ? 'दुरुस्ती (Maintenance)' : 'Maintenance',
          icon: Wrench,
        };
      case 'out_of_service':
      default:
        return {
          bg: 'bg-zinc-100 border-zinc-300 text-zinc-700',
          badgeBg: 'bg-zinc-200 text-zinc-800 border-zinc-300',
          dot: 'bg-zinc-500',
          label: isMarathi ? 'बंद (Out of Service)' : 'Out of Service',
          icon: Ban,
        };
    }
  };

  const statusConfig = getStatusConfig(room.status);

  const STATUS_OPTIONS: { id: RoomStatus; label: string; dot: string }[] = [
    { id: 'available', label: isMarathi ? 'उपलब्ध (Available)' : 'Available', dot: 'bg-emerald-500' },
    { id: 'occupied', label: isMarathi ? 'व्यापलेले (Occupied)' : 'Occupied', dot: 'bg-rose-500' },
    { id: 'reserved', label: isMarathi ? 'राखीव (Reserved)' : 'Reserved', dot: 'bg-amber-500' },
    { id: 'cleaning', label: isMarathi ? 'स्वच्छता (Cleaning)' : 'Cleaning', dot: 'bg-sky-500' },
    { id: 'maintenance', label: isMarathi ? 'दुरुस्ती (Maintenance)' : 'Maintenance', dot: 'bg-slate-500' },
    { id: 'out_of_service', label: isMarathi ? 'बंद (Out of Service)' : 'Out of Service', dot: 'bg-zinc-500' },
  ];

  const handleSelectStatus = (newStatus: RoomStatus) => {
    setIsStatusMenuOpen(false);
    if (room.status === 'occupied' && newStatus !== 'occupied') {
      if (onQuickCheckOut) {
        onQuickCheckOut(room);
        return;
      }
    }
    onStatusChange(room.id, newStatus);
  };

  return (
    <Card
      className={`relative p-4 rounded-2xl border-2 transition-all hover:shadow-md flex flex-col justify-between min-h-[190px] ${statusConfig.bg}`}
    >
      <div>
        {/* Top Header: Room Number + Floor on Left, Status Pill & Edit on Right */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 leading-none">
              {room.number}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-white/90 px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
              {isMarathi ? `मजला ${room.floor}` : `Floor ${room.floor}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 relative" ref={menuRef}>
            {/* Clean Status Pill with Dropdown Trigger */}
            <button
              type="button"
              onClick={() => setIsStatusMenuOpen(!isStatusMenuOpen)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition cursor-pointer hover:opacity-90 shadow-2xs ${statusConfig.badgeBg}`}
              title={isMarathi ? 'खोली स्थिती बदला' : 'Change Room Status'}
            >
              <span className={`w-2 h-2 rounded-full ${statusConfig.dot}`} />
              <span className="max-w-[90px] truncate">{statusConfig.label}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>

            {/* Quick Status Dropdown Menu */}
            {isStatusMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-40 animate-in fade-in zoom-in-95">
                <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {isMarathi ? 'स्थिती निवडा' : 'Select Status'}
                </div>
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectStatus(opt.id)}
                    className="w-full text-left px-3 py-2 text-xs font-semibold hover:bg-slate-50 flex items-center justify-between text-slate-700 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                      <span>{opt.label}</span>
                    </div>
                    {room.status === opt.id && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                  </button>
                ))}
              </div>
            )}

            {/* Edit Button */}
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(room)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 transition cursor-pointer"
                title={isMarathi ? 'खोली संपादित करा' : 'Edit Room'}
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Room Category and Nightly Rate */}
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-3 bg-white/60 px-2.5 py-1.5 rounded-lg border border-slate-200/60">
          <span className="truncate flex items-center gap-1.5">
            <BedDouble className="w-4 h-4 text-violet-600 shrink-0" />
            <span className="font-bold text-slate-800">{roomType?.name || 'Standard'}</span>
          </span>
          {roomType?.base_rate_paise ? (
            <span className="font-mono font-bold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">
              ₹{(roomType.base_rate_paise / 100).toFixed(0)}/{isMarathi ? 'रात्र' : 'n'}
            </span>
          ) : null}
        </div>

        {/* Occupant Guest Card if Occupied */}
        {room.status === 'occupied' && currentGuestName ? (
          <div className="bg-white/95 border border-rose-200 rounded-xl p-2.5 flex items-center gap-2.5 mb-3 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                {isMarathi ? 'सध्याचे पाहुणे' : 'Current Guest'}
              </p>
              <p className="text-xs sm:text-sm font-black text-slate-900 truncate">
                {currentGuestName}
              </p>
            </div>
          </div>
        ) : room.notes ? (
          <p className="text-[11px] text-slate-500 italic truncate mb-3 px-1">{room.notes}</p>
        ) : null}
      </div>

      {/* 1-Click Receptionist Action Button (Large, Unmistakable, Zero Overlap) */}
      <div className="pt-2">
        {room.status === 'available' && onQuickCheckIn && (
          <button
            type="button"
            onClick={() => onQuickCheckIn(room)}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-sm"
          >
            <DoorOpen className="w-4 h-4" />
            <span>{isMarathi ? '+ नवीन चेक-इन' : '+ New Check-in'}</span>
          </button>
        )}

        {room.status === 'occupied' && onQuickCheckOut && (
          <button
            type="button"
            onClick={() => onQuickCheckOut(room)}
            className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-sm"
          >
            <Receipt className="w-4 h-4" />
            <span>{isMarathi ? 'बिल व चेक-आऊट' : 'Bill & Checkout'}</span>
          </button>
        )}

        {room.status === 'cleaning' && (
          <button
            type="button"
            onClick={() => onStatusChange(room.id, 'available')}
            className="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isMarathi ? 'स्वच्छ झाले (Mark Free) ✓' : 'Mark Cleaned & Ready ✓'}</span>
          </button>
        )}

        {room.status === 'maintenance' && (
          <button
            type="button"
            onClick={() => onStatusChange(room.id, 'available')}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-sm"
          >
            <Wrench className="w-4 h-4" />
            <span>{isMarathi ? 'दुरुस्त झाले (Ready) ✓' : 'Mark Ready ✓'}</span>
          </button>
        )}

        {room.status === 'reserved' && onQuickCheckIn && (
          <button
            type="button"
            onClick={() => onQuickCheckIn(room)}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm transition cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs hover:shadow-sm"
          >
            <Calendar className="w-4 h-4" />
            <span>{isMarathi ? 'चेक-इन सुरू करा' : 'Start Check-in'}</span>
          </button>
        )}

        {room.status === 'out_of_service' && (
          <button
            type="button"
            onClick={() => onStatusChange(room.id, 'available')}
            className="w-full py-2 px-3 rounded-xl bg-zinc-600 hover:bg-zinc-700 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <span>{isMarathi ? 'पुन्हा सुरू करा' : 'Reactivate Room'}</span>
          </button>
        )}
      </div>
    </Card>
  );
};
