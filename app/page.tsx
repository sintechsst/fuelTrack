'use client';

import AppLayout from '@/components/AppLayout';
import { 
  TrendingUp, 
  Car, 
  Fuel, 
  DollarSign, 
  Navigation,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { motion } from 'motion/react';
import { useAuth } from '@/hooks/use-auth';
import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, Timestamp, updateDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Vehicle, FuelLog } from '@/lib/firebase-utils';
import { format } from 'date-fns';
import { AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

const StatCard = ({ title, value, unit, icon: Icon, trend, color }: any) => (
  <motion.div 
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100"
  >
    <div className="flex items-start justify-between">
      <div className={`p-3 rounded-xl ${color} bg-opacity-10`}>
        <Icon className={color.replace('bg-', 'text-')} size={24} />
      </div>
      {trend && (
        <div className={`flex items-center gap-1 text-sm font-medium ${trend > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
          {trend > 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
          {Math.abs(trend)}%
        </div>
      )}
    </div>
    <div className="mt-4">
      <p className="text-sm font-medium text-zinc-500">{title}</p>
      <div className="flex items-baseline gap-1">
        <h3 className="text-2xl font-bold text-zinc-900">{value}</h3>
        <span className="text-sm text-zinc-400 font-medium">{unit}</span>
      </div>
    </div>
  </motion.div>
);

export default function Dashboard() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [isFuelModalOpen, setIsFuelModalOpen] = useState(false);
  const [fuelUpdateData, setFuelUpdateData] = useState({ vehicleId: '', level: '' });

  useEffect(() => {
    if (!user) return;

    const vQuery = query(collection(db, 'vehicles'), where('userId', '==', user.uid));
    const lQuery = query(collection(db, 'fuel_logs'), where('userId', '==', user.uid), orderBy('date', 'desc'));

    const unsubV = onSnapshot(vQuery, (snap) => {
      setVehicles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Vehicle)));
    });

    const unsubL = onSnapshot(lQuery, (snap) => {
      setFuelLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as FuelLog)));
      setLoading(false);
    });

    return () => {
      unsubV();
      unsubL();
    };
  }, [user]);

  // Calculations
  const calculateStats = () => {
    const stats = {
      avgConsumption: 0,
      costPerKm: 0,
      totalSpent: 0,
      totalKm: 0,
      autonomy: 0
    };

    if (fuelLogs.length === 0) {
      if (vehicles.length > 0) {
        const v = vehicles[0];
        const effectiveConsumption = 10; // Default fallback
        if (v.currentFuelLevel !== undefined) {
          stats.autonomy = v.currentFuelLevel * effectiveConsumption;
        } else {
          stats.autonomy = v.tankCapacity * effectiveConsumption;
        }
      }
      return stats;
    }

    let totalDistanceForConsumption = 0;
    let totalLitersForConsumption = 0;
    let totalDistance = 0;
    let totalLitersFallback = 0;

    // Group logs by vehicle
    const logsByVehicle: { [key: string]: FuelLog[] } = {};
    fuelLogs.forEach(log => {
      if (!logsByVehicle[log.vehicleId]) logsByVehicle[log.vehicleId] = [];
      logsByVehicle[log.vehicleId].push(log);
    });

    Object.keys(logsByVehicle).forEach(vehicleId => {
      const vLogs = [...logsByVehicle[vehicleId]].sort((a, b) => a.date.toMillis() - b.date.toMillis());
      if (vLogs.length < 2) return;

      // 1. Full-to-Full calculation (Most accurate)
      let firstFullIndex = vLogs.findIndex(l => l.fullTank);
      let lastFullIndex = -1;
      for (let i = vLogs.length - 1; i >= 0; i--) {
        if (vLogs[i].fullTank) {
          lastFullIndex = i;
          break;
        }
      }

      if (firstFullIndex !== -1 && lastFullIndex !== -1 && firstFullIndex < lastFullIndex) {
        const dist = vLogs[lastFullIndex].odometer - vLogs[firstFullIndex].odometer;
        const liters = vLogs.slice(firstFullIndex + 1, lastFullIndex + 1).reduce((acc, l) => acc + l.liters, 0);
        if (dist > 0 && liters > 0) {
          totalDistanceForConsumption += dist;
          totalLitersForConsumption += liters;
        }
      }

      // 2. Fallback calculation (Total distance / Total liters except first fill)
      const distTotal = vLogs[vLogs.length - 1].odometer - vLogs[0].odometer;
      const litersTotal = vLogs.slice(1).reduce((acc, l) => acc + l.liters, 0);
      if (distTotal > 0) {
        totalDistance += distTotal;
        totalLitersFallback += litersTotal;
      }
    });

    // Use Full-to-Full if available, otherwise fallback
    const avgConsumption = totalLitersForConsumption > 0 
      ? totalDistanceForConsumption / totalLitersForConsumption 
      : (totalLitersFallback > 0 ? totalDistance / totalLitersFallback : 0);
    
    // Cost per KM
    let allDist = 0;
    let allCost = 0;
    Object.keys(logsByVehicle).forEach(vehicleId => {
        const vLogs = [...logsByVehicle[vehicleId]].sort((a, b) => a.date.toMillis() - b.date.toMillis());
        if (vLogs.length >= 2) {
            const d = vLogs[vLogs.length - 1].odometer - vLogs[0].odometer;
            const c = vLogs.slice(1).reduce((acc, l) => acc + l.totalCost, 0);
            if (d > 0) {
                allDist += d;
                allCost += c;
            }
        }
    });
    const costPerKm = allDist > 0 ? allCost / allDist : 0;
    
    const totalSpent = fuelLogs.reduce((acc, log) => acc + log.totalCost, 0);
    
    // Autonomy calculation
    const latestLog = fuelLogs[0];
    const latestVehicle = vehicles.find(v => v.id === latestLog.vehicleId);
    
    let autonomy = 0;
    // Use a default consumption if we don't have enough logs yet (e.g. 10 km/L)
    const effectiveConsumption = avgConsumption > 0 ? avgConsumption : 10;

    if (latestVehicle) {
        const vLogs = [...logsByVehicle[latestVehicle.id]].sort((a, b) => b.date.toMillis() - a.date.toMillis()); // Descending
        const lastFullLog = vLogs.find(l => l.fullTank);
        
        // Check if there's a manual update that is more recent than the latest log
        const hasManualUpdate = latestVehicle.currentFuelLevel !== undefined && 
                               latestVehicle.lastFuelUpdate && 
                               latestVehicle.lastFuelUpdate.toMillis() > latestLog.date.toMillis();

        if (hasManualUpdate) {
            autonomy = (latestVehicle.currentFuelLevel || 0) * effectiveConsumption;
        } else if (lastFullLog) {
            const distSinceFull = latestLog.odometer - lastFullLog.odometer;
            const litersAddedSinceFull = vLogs
                .filter(l => l.date.toMillis() > lastFullLog.date.toMillis() && l.date.toMillis() < latestLog.date.toMillis())
                .reduce((acc, l) => acc + l.liters, 0);
            
            // Current fuel = Capacity - (dist since full / cons) + liters added since full + latest log liters
            const estimatedFuel = latestVehicle.tankCapacity - (distSinceFull / effectiveConsumption) + litersAddedSinceFull + (latestLog.fullTank ? 0 : latestLog.liters);
            const finalFuel = latestLog.fullTank ? latestVehicle.tankCapacity : estimatedFuel;
            autonomy = Math.max(0, finalFuel * effectiveConsumption);
        } else {
            // Fallback: Use tank capacity * effective consumption (Maximum potential range)
            // Or if we have at least one log, assume it's the current level if it was full, or just use capacity
            autonomy = latestVehicle.tankCapacity * effectiveConsumption;
        }
    }

    return {
      avgConsumption,
      costPerKm,
      totalSpent,
      totalKm: totalDistance,
      autonomy
    };
  };

  const stats = calculateStats();

  const chartData = fuelLogs
    .filter(log => selectedVehicleId === 'all' || log.vehicleId === selectedVehicleId)
    .sort((a, b) => a.date.toMillis() - b.date.toMillis()) // chronological
    .map((log, i, arr) => {
      if (i === 0) return null;
      const prev = arr[i - 1];
      const dist = log.odometer - prev.odometer;
      if (dist <= 0 || log.liters <= 0) return null;

      const consumption = dist / log.liters;
      return {
        date: format(log.date.toDate(), 'MMM dd'),
        consumption: parseFloat(consumption.toFixed(2))
      };
    })
    .filter((d): d is { date: string; consumption: number } => d !== null)
    .slice(-15); // Show last 15 points

  const handleFuelUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuelUpdateData.vehicleId || !fuelUpdateData.level) return;

    try {
      await updateDoc(doc(db, 'vehicles', fuelUpdateData.vehicleId), {
        currentFuelLevel: Number(fuelUpdateData.level),
        lastFuelUpdate: Timestamp.now()
      });
      setIsFuelModalOpen(false);
      setFuelUpdateData({ vehicleId: '', level: '' });
    } catch (error) {
      console.error('Error updating fuel level:', error);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-zinc-900">Dashboard</h1>
          <p className="text-zinc-500">Bem-vindo de volta, {user?.displayName}. Aqui está o resumo dos seus veículos.</p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard 
            title="Consumo Médio" 
            value={stats.avgConsumption.toFixed(2)} 
            unit="km/L" 
            icon={TrendingUp} 
            color="bg-emerald-500"
          />
          <StatCard 
            title="Custo por KM" 
            value={`R$${stats.costPerKm.toFixed(2)}`} 
            unit="/km" 
            icon={DollarSign} 
            color="bg-blue-500"
          />
          <StatCard 
            title="Total Gasto" 
            value={`R$${stats.totalSpent.toLocaleString()}`} 
            unit="total" 
            icon={Fuel} 
            color="bg-orange-500"
          />
          <div className="relative group">
            <StatCard 
              title="Autonomia Est." 
              value={stats.autonomy.toFixed(0)} 
              unit="km" 
              icon={Navigation} 
              color="bg-purple-500"
            />
            <button 
              onClick={() => {
                const latestLog = fuelLogs[0];
                setFuelUpdateData({ 
                  vehicleId: latestLog?.vehicleId || (vehicles[0]?.id || ''), 
                  level: '' 
                });
                setIsFuelModalOpen(true);
              }}
              className="absolute top-2 right-2 p-1.5 bg-zinc-50 text-purple-600 rounded-lg border border-purple-100 shadow-sm text-[10px] font-bold uppercase tracking-tighter hover:bg-purple-50 transition-colors"
            >
              Ajustar Nível
            </button>
          </div>
        </div>

        {/* Fuel Update Modal */}
        <AnimatePresence>
          {isFuelModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsFuelModalOpen(false)}
                className="absolute inset-0 bg-zinc-950/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden"
              >
                <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-zinc-900">Ajustar Nível Atual</h2>
                  <button onClick={() => setIsFuelModalOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                    <X size={20} />
                  </button>
                </div>
                <form onSubmit={handleFuelUpdate} className="p-6 space-y-4">
                  <div className="space-y-1">
                    <label className="text-sm font-bold text-zinc-700">Veículo</label>
                    <select 
                      className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                      value={fuelUpdateData.vehicleId}
                      onChange={e => setFuelUpdateData({...fuelUpdateData, vehicleId: e.target.value})}
                    >
                      {vehicles.map(v => (
                        <option key={v.id} value={v.id}>{v.brand} {v.model}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-bold text-zinc-700">Litros no Tanque (Aprox.)</label>
                    <div className="relative">
                      <input 
                        required
                        type="number" 
                        step="0.1"
                        placeholder="ex: 18"
                        className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                        value={fuelUpdateData.level}
                        onChange={e => setFuelUpdateData({...fuelUpdateData, level: e.target.value})}
                      />
                      <span className="absolute right-4 top-2 text-zinc-400 font-bold">L</span>
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 italic">
                      Dica: Se o ponteiro está em 1/4 e o tanque é 50L, coloque 12.5L.
                    </p>
                  </div>
                  <button 
                    type="submit"
                    className="w-full bg-purple-500 text-white py-3 rounded-xl font-bold hover:bg-purple-600 transition-all shadow-lg shadow-purple-500/20 mt-2"
                  >
                    Atualizar Autonomia
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <h3 className="text-lg font-bold text-zinc-900">Evolução do Consumo</h3>
              <div className="flex items-center gap-2">
                <select 
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className="text-sm border border-zinc-200 bg-zinc-50 rounded-lg px-3 py-1.5 font-medium text-zinc-600 focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value="all">Todos os Veículos</option>
                  {vehicles.map(v => (
                    <option key={v.id} value={v.id}>{v.brand} {v.model}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorCons" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f4f4f5" />
                  <XAxis 
                    dataKey="date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#a1a1aa', fontSize: 12 }}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="consumption" 
                    stroke="#10b981" 
                    strokeWidth={3}
                    fillOpacity={1} 
                    fill="url(#colorCons)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-zinc-100">
            <h3 className="text-lg font-bold text-zinc-900 mb-6">Veículos Ativos</h3>
            <div className="space-y-4">
              {vehicles.length === 0 ? (
                <div className="text-center py-8">
                  <Car className="mx-auto text-zinc-300 mb-2" size={32} />
                  <p className="text-sm text-zinc-500">Nenhum veículo registrado ainda.</p>
                </div>
              ) : (
                vehicles.map(vehicle => (
                  <div key={vehicle.id} className="flex items-center gap-4 p-3 rounded-xl hover:bg-zinc-50 transition-colors border border-transparent hover:border-zinc-100">
                    <div className="w-10 h-10 bg-zinc-100 rounded-lg flex items-center justify-center text-zinc-500">
                      <Car size={20} />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-zinc-900">{vehicle.brand} {vehicle.model}</p>
                      <p className="text-xs text-zinc-500">{vehicle.year} • {vehicle.fuelType}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-zinc-400">Tanque</p>
                      <p className="text-sm font-bold text-zinc-900">{vehicle.tankCapacity}L</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
