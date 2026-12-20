import { useEffect } from 'react'
import { Platform, Text, TouchableOpacity, View } from 'react-native'
import { useFonts } from 'expo-font'
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold'
import {
  Stack,
  useRouter,
  usePathname,
  ThemeProvider as NavigationThemeProvider,
  DefaultTheme,
} from 'expo-router'
import { QueryProvider } from '../src/providers/QueryProvider'
import { AuthProvider, useAuth } from '../src/providers/AuthProvider'
import { useTimezoneSync } from '../src/hooks/useTimezoneSync'
import { ErrorBoundary } from '../src/components/ErrorBoundary'
import { OfflineBanner } from '../src/components/OfflineBanner'
import { BottomNav } from '../src/components/BottomNav'
import { ThemeProvider } from '../src/theme/ThemeProvider'
import { useThemeColors, fonts, DISPLAY_FONT } from '../src/theme/tokens'

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { token, isLoading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (isLoading) return
    if (!token && !pathname.startsWith('/auth')) {
      router.replace('/auth/login')
    }
  }, [token, isLoading, pathname, router])
  useTimezoneSync(!!token && !isLoading)

  return <>{children}</>
}

/**
 * One navigation stack themed from the app tokens (the default header stayed white
 * in dark mode), with Spanish titles for every route. Screens that draw their own
 * header with a back link hide the stack header so there is never a double title.
 */
/** Widest content column on desktop web; phones and tablets are narrower anyway. */
const CONTENT_MAX_WIDTH = 960

/**
 * Opened from a link or after a reload there is no screen to go back to, so
 * the stack shows no back arrow: offer the way home instead (Auditar 2026-10-05).
 */
function HomeLink({ color }: { color: string }) {
  const router = useRouter()
  return (
    <TouchableOpacity
      testID="header-home"
      accessibilityRole="link"
      accessibilityLabel="Ir al inicio"
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
      onPress={() => router.replace('/')}
    >
      <Text style={{ color, fontWeight: '600', fontSize: 16 }}>‹ Inicio</Text>
    </TouchableOpacity>
  )
}

function AppStack() {
  const c = useThemeColors()
  const own = { headerShown: false }
  // The navigator paints the area around the centered content column on wide
  // screens; give it the app palette instead of react-navigation's default white.
  const navigationTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: c.paper,
      card: c.surface,
      text: c.ink,
      border: c.line,
      primary: c.terracotta,
    },
  }
  return (
    <NavigationThemeProvider value={navigationTheme}>
      <Stack
        screenOptions={({ navigation, route }) => ({
          headerLeft:
            route.name !== 'index' && !navigation.canGoBack()
              ? () => <HomeLink color={c.terracotta} />
              : undefined,
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.terracotta,
          headerTitleStyle: { color: c.ink, fontFamily: fonts.display },
          headerShadowVisible: false,
          // Desktop web: keep content at a readable width, centered (2026-10-01 audit)
          contentStyle: {
            backgroundColor: c.paper,
            width: '100%',
            maxWidth: CONTENT_MAX_WIDTH,
            alignSelf: 'center',
          },
        })}
      >
        <Stack.Screen name="index" options={{ title: 'Recetario', ...own }} />
        <Stack.Screen name="recipe/[id]" options={{ title: 'Receta' }} />
        <Stack.Screen name="recipe/new" options={{ title: 'Nueva receta' }} />
        <Stack.Screen name="importar" options={{ title: 'Importar receta' }} />
        <Stack.Screen name="recipe/[id]/edit" options={{ title: 'Editar receta' }} />
        <Stack.Screen name="recipe/[id]/cook" options={{ title: 'Modo cocina', ...own }} />
        <Stack.Screen name="menu/index" options={{ title: 'Menú semanal' }} />
        <Stack.Screen name="menu/pick" options={{ title: 'Elegir receta' }} />
        <Stack.Screen name="menu/shopping-list" options={{ title: 'Lista de compras' }} />
        <Stack.Screen name="heladera/index" options={{ title: '¿Qué cocino?' }} />
        <Stack.Screen name="pantry/index" options={{ title: 'Despensa' }} />
        <Stack.Screen name="auth/login" options={{ title: 'Ingresar', ...own }} />
        <Stack.Screen name="auth/register" options={{ title: 'Crear cuenta', ...own }} />
        <Stack.Screen name="auth/forgot" options={{ title: 'Restablecer contraseña', ...own }} />
        <Stack.Screen name="profile/index" options={{ title: 'Mi perfil' }} />
        <Stack.Screen name="household/index" options={{ title: 'Mi hogar' }} />
        <Stack.Screen name="stats/index" options={{ title: 'Estadísticas' }} />
        <Stack.Screen name="library/index" options={{ title: 'Biblioteca' }} />
        <Stack.Screen name="collections/index" options={{ title: 'Colecciones' }} />
        <Stack.Screen name="collections/[id]" options={{ title: 'Colección' }} />
        <Stack.Screen name="config/index" options={{ title: 'Configuración' }} />
      </Stack>
    </NavigationThemeProvider>
  )
}

export default function RootLayout() {
  // Fraunces for titles (Cocina cálida). Web shows the serif fallback until it
  // arrives; native waits for it, since an unloaded family would not render
  const [fontsLoaded, fontError] = useFonts({ [DISPLAY_FONT]: Fraunces_600SemiBold })
  if (!fontsLoaded && !fontError && Platform.OS !== 'web') return null
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <AuthProvider>
          <QueryProvider>
            <AuthGuard>
              <View style={{ flex: 1 }}>
                <OfflineBanner />
                <AppStack />
                <BottomNav />
              </View>
            </AuthGuard>
          </QueryProvider>
        </AuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  )
}
