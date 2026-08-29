import {
  RiDashboardLine,
  RiBuildingLine,
  RiTeamLine,
  RiScissorsLine,
  RiGiftLine,
  RiUserLine,
  RiShoppingBagLine,
  RiArchiveLine,
  RiTruckLine,
  RiShoppingCartLine,
  RiBankCardLine,
  RiPriceTag3Line,
  RiStarLine,
  RiBarChartLine,
  RiCalendarLine,
  RiTimeLine,
  RiAppsLine,
  RiUserSettingsLine,
  RiFileTextLine,
  RiHeartPulseLine,
  RiSettingsLine,
} from 'react-icons/ri'

const iconMap = {
  dashboard: RiDashboardLine,
  branches: RiBuildingLine,
  tenants: RiBuildingLine,
  staff: RiTeamLine,
  users: RiUserSettingsLine,
  services: RiScissorsLine,
  packages: RiGiftLine,
  customers: RiUserLine,
  products: RiShoppingBagLine,
  inventory: RiArchiveLine,
  transfers: RiTruckLine,
  orders: RiShoppingCartLine,
  payments: RiBankCardLine,
  promotions: RiPriceTag3Line,
  reviews: RiStarLine,
  analytics: RiBarChartLine,
  appointments: RiCalendarLine,
  schedule: RiTimeLine,
  api: RiAppsLine,
  audit: RiFileTextLine,
  health: RiHeartPulseLine,
  settings: RiSettingsLine,
}

export default function NavIcon({ name, className = '' }) {
  const Icon = iconMap[name] ?? RiDashboardLine
  return <Icon className={className} />
}
