'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from '@/lib/i18n';
import { useBusiness } from '@/components/layout/BusinessProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { roomRepository } from '@/lib/stay/repositories/roomRepository';
import { roomTypeRepository } from '@/lib/stay/repositories/roomTypeRepository';
import { bookingRepository } from '@/lib/stay/repositories/bookingRepository';
import { guestRepository } from '@/lib/stay/repositories/guestRepository';
import type { Room, RoomType, RoomStatus, Booking, Guest } from '@/lib/stay/types';
import { RoomCard } from './RoomCard';
import { AddRoomDialog } from './AddRoomDialog';
import { AddRoomTypeDialog } from './AddRoomTypeDialog';
import { NewBookingDialog } from '../bookings/NewBookingDialog';
import { CheckOutWizard } from '../checkout/CheckOutWizard';
import { 
  BedDouble, 
  Plus, 
  Layers, 
  RefreshCw, 
  Filter, 
  Search,
  Building2,
  CheckCircle2,
  User,
  Sparkles,
  LayoutGrid,
  List
} from 'lucide-react';

export const RoomsPage: React.FC = () => {
  const { language } = useTranslation();
  const isMarathi = language === 'mr';
  const business = useBusiness();
  const businessId = business?.id || 'default';

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [activeBookings, setActiveBookings] = useState<Booking[]>([]);
  const [guests, setGuests] = useState<Record<string, Guest>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedFloor, setSelectedFloor] = useState<string>('all');
  const [groupByFloor, setGroupByFloor] = useState<boolean>(true);

  // Modals
  const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [isAddTypeOpen, setIsAddTypeOpen] = useState(false);
  const [editingType, setEditingType] = useState<RoomType | null>(null);

  // Contextual checkin/checkout modals
  const [checkInRoomId, setCheckInRoomId] = useState<string | null>(null);
  const [checkOutBooking, setCheckOutBooking] = useState<Booking | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedRooms, fetchedTypes, fetchedBookings, fetchedGuests] = await Promise.all([
        roomRepository.findAll(businessId, true),
        roomTypeRepository.findAll(businessId, true),
        bookingRepository.findByStatus(businessId, 'checked_in'),
        guestRepository.findAll(businessId),
      ]);

      setRooms(fetchedRooms);
      setRoomTypes(fetchedTypes);
      setActiveBookings(fetchedBookings);

      const guestMap: Record<string, Guest> = {};
      fetchedGuests.forEach((g) => {
        guestMap[g.id] = g;
      });
      setGuests(guestMap);
    } catch (err) {
      console.error('Failed to load rooms data', err);
    } finally {
      setIsLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (roomId: string, newStatus: RoomStatus) => {
    // Intercept: Prevent silent status release of occupied rooms without settlement
    const activeBooking = activeBookings.find((b) => b.room_id === roomId);
    if (activeBooking && newStatus !== 'occupied') {
      setCheckOutBooking(activeBooking);
      return;
    }

    try {
      await roomRepository.updateStatus(roomId, newStatus);
      setRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, status: newStatus } : r))
      );
    } catch (err) {
      console.error('Failed to update room status', err);
    }
  };

  const roomTypeMap = useMemo(() => {
    const map: Record<string, RoomType> = {};
    roomTypes.forEach((rt) => {
      map[rt.id] = rt;
    });
    return map;
  }, [roomTypes]);

  // Map occupied room ID to current guest name
  const currentGuestByRoomId = useMemo(() => {
    const map: Record<string, string> = {};
    activeBookings.forEach((b) => {
      if (b.room_id) {
        const g = guests[b.primary_guest_id];
        map[b.room_id] = g ? g.name : 'Occupant';
      }
    });
    return map;
  }, [activeBookings, guests]);

  // Summary counts for KPIs
  const counts = useMemo(() => {
    return {
      total: rooms.length,
      available: rooms.filter((r) => r.status === 'available').length,
      occupied: rooms.filter((r) => r.status === 'occupied').length,
      cleaning: rooms.filter((r) => r.status === 'cleaning').length,
      other: rooms.filter((r) => !['available', 'occupied', 'cleaning'].includes(r.status)).length,
    };
  }, [rooms]);

  // Unique floors list for filtering & grouping
  const floors = useMemo(() => {
    const set = new Set<number>();
    rooms.forEach((r) => set.add(r.floor));
    return Array.from(set).sort((a, b) => a - b);
  }, [rooms]);

  // Filtered rooms
  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      if (selectedStatus !== 'all' && r.status !== selectedStatus) return false;
      if (selectedFloor !== 'all' && r.floor.toString() !== selectedFloor) return false;
      if (q) {
        const matchRoomNum = r.number.toLowerCase().includes(q);
        const guestName = currentGuestByRoomId[r.id]?.toLowerCase() || '';
        const matchGuest = guestName.includes(q);
        const matchType = roomTypeMap[r.room_type_id]?.name.toLowerCase().includes(q);
        if (!matchRoomNum && !matchGuest && !matchType) return false;
      }
      return true;
    });
  }, [rooms, selectedStatus, selectedFloor, searchQuery, currentGuestByRoomId, roomTypeMap]);

  // Rooms grouped by floor for floor-wise section view
  const roomsByFloor = useMemo(() => {
    const groups: { floor: number; rooms: Room[] }[] = [];
    floors.forEach((f) => {
      const fRooms = filteredRooms.filter((r) => r.floor === f);
      if (fRooms.length > 0) {
        groups.push({ floor: f, rooms: fRooms });
      }
    });
    return groups;
  }, [floors, filteredRooms]);

  // Quick Checkout trigger for occupied room
  const handleQuickCheckout = (r: Room) => {
    const foundBooking = activeBookings.find((b) => b.room_id === r.id);
    if (foundBooking) {
      setCheckOutBooking(foundBooking);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2">
            <BedDouble className="w-6 h-6 text-violet-600" />
            <span>{isMarathi ? 'खोल्या व रॅक फलक (Rooms Rack)' : 'Rooms & Rack Management'}</span>
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-1">
            {isMarathi
              ? 'खोल्यांची थेट स्थिती पहा, नवीन चेक-इन करा आणि बिल गोळा करा'
              : 'Live room rack for instant check-in, checkout billing and room turnover'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            isLoading={isLoading}
            className="flex items-center gap-1.5 min-h-[40px] text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isMarathi ? 'रिफ्रेश' : 'Refresh'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEditingType(null);
              setIsAddTypeOpen(true);
            }}
            className="flex items-center gap-1.5 min-h-[40px] font-bold text-xs"
          >
            <Layers className="w-4 h-4 text-violet-600" />
            <span>{isMarathi ? '+ खोली प्रकार (Rate)' : '+ Room Type'}</span>
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setEditingRoom(null);
              setIsAddRoomOpen(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 min-h-[40px] shadow-sm text-xs sm:text-sm px-4"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{isMarathi ? '+ नवीन खोली जोडा' : '+ Add Room'}</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Pastel KPI Summary Tiles (Top Paid PMS Style) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Rooms */}
        <button
          type="button"
          onClick={() => setSelectedStatus('all')}
          className={`p-4 rounded-2xl border-2 transition text-left cursor-pointer ${
            selectedStatus === 'all'
              ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${selectedStatus === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
              {isMarathi ? 'एकूण खोल्या' : 'Total Rooms'}
            </span>
            <Building2 className={`w-4 h-4 ${selectedStatus === 'all' ? 'text-slate-300' : 'text-slate-400'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-2 font-mono">{counts.total}</p>
        </button>

        {/* Available Rooms */}
        <button
          type="button"
          onClick={() => setSelectedStatus('available')}
          className={`p-4 rounded-2xl border-2 transition text-left cursor-pointer ${
            selectedStatus === 'available'
              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
              : 'bg-emerald-50/90 border-emerald-200 hover:border-emerald-300 text-emerald-950'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${selectedStatus === 'available' ? 'text-emerald-100' : 'text-emerald-700'}`}>
              {isMarathi ? 'उपलब्ध (Free)' : 'Available'}
            </span>
            <CheckCircle2 className={`w-4 h-4 ${selectedStatus === 'available' ? 'text-emerald-200' : 'text-emerald-600'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-2 font-mono">{counts.available}</p>
        </button>

        {/* Occupied Rooms */}
        <button
          type="button"
          onClick={() => setSelectedStatus('occupied')}
          className={`p-4 rounded-2xl border-2 transition text-left cursor-pointer ${
            selectedStatus === 'occupied'
              ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
              : 'bg-rose-50/90 border-rose-200 hover:border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${selectedStatus === 'occupied' ? 'text-rose-100' : 'text-rose-700'}`}>
              {isMarathi ? 'व्यापलेले (Occupied)' : 'Occupied'}
            </span>
            <User className={`w-4 h-4 ${selectedStatus === 'occupied' ? 'text-rose-200' : 'text-rose-600'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-2 font-mono">{counts.occupied}</p>
        </button>

        {/* Cleaning Rooms */}
        <button
          type="button"
          onClick={() => setSelectedStatus('cleaning')}
          className={`p-4 rounded-2xl border-2 transition text-left cursor-pointer ${
            selectedStatus === 'cleaning'
              ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
              : 'bg-sky-50/90 border-sky-200 hover:border-sky-300 text-sky-950'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${selectedStatus === 'cleaning' ? 'text-sky-100' : 'text-sky-700'}`}>
              {isMarathi ? 'स्वच्छता (Turnover)' : 'Cleaning'}
            </span>
            <Sparkles className={`w-4 h-4 ${selectedStatus === 'cleaning' ? 'text-sky-200' : 'text-sky-600'}`} />
          </div>
          <p className="text-2xl sm:text-3xl font-black mt-2 font-mono">{counts.cleaning}</p>
        </button>
      </div>

      {/* 3. Search and Floor Navigation Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isMarathi ? 'खोली क्र. किंवा पाहुण्याचे नाव शोधा (उदा. 101, Ramesh)...' : 'Search room # or guest name (e.g. 101, Ramesh)...'}
              className="pl-9 text-xs sm:text-sm font-medium rounded-xl border-slate-200"
            />
          </div>

          {/* Group Toggle & Floor Tabs */}
          <div className="flex items-center gap-2 flex-wrap justify-between md:justify-end">
            {/* View Mode Toggle: Floor Sections vs Flat Grid */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setGroupByFloor(true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  groupByFloor ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 text-violet-600" />
                <span>{isMarathi ? 'मजल्यानुसार (By Floor)' : 'By Floor'}</span>
              </button>

              <button
                type="button"
                onClick={() => setGroupByFloor(false)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  !groupByFloor ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-slate-600" />
                <span>{isMarathi ? 'सर्व ग्रिड (All)' : 'All Grid'}</span>
              </button>
            </div>

            {/* Floor Filter Dropdown if multi-floor */}
            {floors.length > 1 && (
              <select
                value={selectedFloor}
                onChange={(e) => setSelectedFloor(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="all">{isMarathi ? 'सर्व मजले (All Floors)' : 'All Floors'}</option>
                {floors.map((f) => (
                  <option key={f} value={f.toString()}>
                    {isMarathi ? `मजला ${f}` : `Floor ${f}`}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Status Filter Badges */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" />
            <span>{isMarathi ? 'फिल्टर' : 'Filter'}:</span>
          </span>

          {[
            { id: 'all', label: isMarathi ? 'सर्व खोल्या' : 'All Rooms' },
            { id: 'available', label: isMarathi ? 'उपलब्ध (Free)' : 'Available' },
            { id: 'occupied', label: isMarathi ? 'व्यापलेले (Occupied)' : 'Occupied' },
            { id: 'reserved', label: isMarathi ? 'राखीव (Reserved)' : 'Reserved' },
            { id: 'cleaning', label: isMarathi ? 'स्वच्छता (Cleaning)' : 'Cleaning' },
            { id: 'maintenance', label: isMarathi ? 'दुरुस्ती (Maintenance)' : 'Maintenance' },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setSelectedStatus(tab.id)}
              className={`px-3 py-1 rounded-lg transition cursor-pointer whitespace-nowrap text-xs font-bold ${
                selectedStatus === tab.id
                  ? 'bg-slate-900 text-white shadow-2xs font-black'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Rooms Content (Grouped by Floor or All Grid) */}
      {isLoading ? (
        <div className="p-16 text-center text-sm font-semibold text-slate-500 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-violet-600" />
          <span>{isMarathi ? 'खोल्या लोड करत आहे...' : 'Loading room matrix...'}</span>
        </div>
      ) : filteredRooms.length === 0 ? (
        <Card className="p-16 text-center border-dashed border-2 bg-white rounded-2xl">
          <BedDouble className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">
            {isMarathi ? 'कोणतीही खोली सापडली नाही' : 'No rooms found'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-5 max-w-sm mx-auto">
            {rooms.length === 0
              ? isMarathi
                ? 'तुमच्या लॉजच्या खोल्या (उदा. १०१, १०२) तयार करा व फ्रंट-डेस्क सुरू करा'
                : 'Add rooms like 101, 102 to begin front-desk operations'
              : isMarathi
              ? 'निवडलेल्या निकषांनुसार किंवा शोधानुसार कोणतीही खोली नाही'
              : 'No rooms match your filter or search criteria'}
          </p>
          {rooms.length === 0 && (
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsAddRoomOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white min-h-[42px] px-6 font-bold"
            >
              + {isMarathi ? 'पहिली खोली जोडा' : 'Add First Room'}
            </Button>
          )}
        </Card>
      ) : groupByFloor && roomsByFloor.length > 0 ? (
        /* Floor-by-Floor Section Presentation (Top Hotel PMS Standard) */
        <div className="space-y-8">
          {roomsByFloor.map(({ floor, rooms: fRooms }) => {
            const availCount = fRooms.filter((r) => r.status === 'available').length;
            const occCount = fRooms.filter((r) => r.status === 'occupied').length;

            return (
              <div key={floor} className="space-y-3">
                {/* Floor Header Bar */}
                <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-violet-600" />
                    <h2 className="text-sm font-black text-slate-900 tracking-tight">
                      {isMarathi ? `मजला ${floor} (${floor === 0 ? 'तळमजला' : `${floor} ला मजला`})` : `Floor ${floor}`}
                    </h2>
                    <span className="text-xs font-semibold text-slate-400">
                      • {fRooms.length} {isMarathi ? 'खोल्या' : 'rooms'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {availCount} {isMarathi ? 'उपलब्ध' : 'free'}
                    </span>
                    <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                      {occCount} {isMarathi ? 'व्यापलेले' : 'occupied'}
                    </span>
                  </div>
                </div>

                {/* Rooms Grid for this floor: generous responsive cards, no overlap */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
                  {fRooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      roomType={roomTypeMap[room.room_type_id]}
                      currentGuestName={currentGuestByRoomId[room.id]}
                      onStatusChange={handleStatusChange}
                      onEdit={(r) => {
                        setEditingRoom(r);
                        setIsAddRoomOpen(true);
                      }}
                      onQuickCheckIn={(r) => setCheckInRoomId(r.id)}
                      onQuickCheckOut={(r) => handleQuickCheckout(r)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Flat Grid View: generous responsive cards, no overlap */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
          {filteredRooms.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              roomType={roomTypeMap[room.room_type_id]}
              currentGuestName={currentGuestByRoomId[room.id]}
              onStatusChange={handleStatusChange}
              onEdit={(r) => {
                setEditingRoom(r);
                setIsAddRoomOpen(true);
              }}
              onQuickCheckIn={(r) => setCheckInRoomId(r.id)}
              onQuickCheckOut={(r) => handleQuickCheckout(r)}
            />
          ))}
        </div>
      )}

      {/* Add / Edit Room Modal */}
      <AddRoomDialog
        businessId={businessId}
        roomTypes={roomTypes}
        isOpen={isAddRoomOpen}
        onClose={() => {
          setIsAddRoomOpen(false);
          setEditingRoom(null);
        }}
        onSuccess={() => {
          loadData();
        }}
        initialData={editingRoom}
      />

      {/* Add / Edit Room Type Modal */}
      <AddRoomTypeDialog
        businessId={businessId}
        isOpen={isAddTypeOpen}
        onClose={() => {
          setIsAddTypeOpen(false);
          setEditingType(null);
        }}
        onSuccess={() => {
          loadData();
        }}
        initialData={editingType}
      />

      {/* Contextual Quick Check-in Dialog */}
      {checkInRoomId && (
        <NewBookingDialog
          businessId={businessId}
          isOpen={Boolean(checkInRoomId)}
          initialRoomId={checkInRoomId}
          initialMode="walkin"
          onClose={() => setCheckInRoomId(null)}
          onSuccess={() => {
            setCheckInRoomId(null);
            loadData();
          }}
        />
      )}

      {/* Contextual Quick Checkout Wizard */}
      {checkOutBooking && (
        <CheckOutWizard
          isOpen={Boolean(checkOutBooking)}
          onClose={() => setCheckOutBooking(null)}
          booking={checkOutBooking}
          businessId={businessId}
          onSuccess={() => {
            setCheckOutBooking(null);
            loadData();
          }}
        />
      )}
    </div>
  );
};
