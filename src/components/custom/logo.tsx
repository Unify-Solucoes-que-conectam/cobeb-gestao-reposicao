import LogoLight from '@/assets/cobeb-logo-light.svg?react'
import LogoDark from '@/assets/cobeb-logo-dark.svg?react'
import { useTheme } from '@/hooks/use-theme'
import { imagemTemporada, useTemporada } from '@/lib/temporada'
import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  variant?: 'light' | 'dark'
}
export function Logo({ className, variant }: LogoProps) {

  // aplica logomarca de acordo com o tema (claro/escuro)
  const clara = useTheme().theme === 'dark' || variant === 'light'

  // na temporada (Natal etc.) usa a logo da temporada, se existir
  const temporada = useTemporada()
  const logoTemporada = imagemTemporada(clara ? 'logo-light' : 'logo-dark', temporada)
  if (logoTemporada) {
    return <img src={logoTemporada} alt='COBEB' className={cn(className, 'h-full object-contain')} />
  }

  const Logo = clara ? LogoLight : LogoDark

  return (
    <Logo className={cn(className, 'h-full')}/>
  )
}
