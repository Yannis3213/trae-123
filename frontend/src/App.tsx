import { Route } from '@solidjs/router';
import { Box, Container, Flex, Heading, HStack, Text, Spacer, Button, Select, Option, Badge } from '@hope-ui/solid';
import { useAuth } from './stores/auth';
import type { Role } from './types';
import ListPage from './pages/list';
import DetailPage from './pages/detail';
import BatchPage from './pages/batch';

const ROLE_LABELS: Record<Role, string> = {
  '消防文员': '消防文员',
  '防火监督员': '防火监督员',
  '站点负责人': '站点负责人',
};

const ROLE_OPTIONS: Role[] = ['消防文员', '防火监督员', '站点负责人'];

const ROLE_TO_USERNAME: Record<Role, string> = {
  '消防文员': 'clerk',
  '防火监督员': 'fire_officer',
  '站点负责人': 'station_chief',
};

function Header() {
  const { state, switchUser, logout } = useAuth();

  const handleRoleChange = (role: string | undefined) => {
    if (!role) return;
    const username = ROLE_TO_USERNAME[role as Role];
    if (username) {
      switchUser(username);
    }
  };

  return (
    <Box as="header" bg="danger.600" color="white" py="3" px="4" shadow="md">
      <Container maxW="7xl">
        <Flex align="center">
          <HStack spacing="3">
            <Box
              w="10"
              h="10"
              rounded="md"
              bg="danger.700"
              display="flex"
              alignItems="center"
              justifyContent="center"
              fontWeight="bold"
              fontSize="xl"
            >
              🚒
            </Box>
            <Heading size="lg" fontWeight="bold">消防救援站-月底集中处理消防演练单系统</Heading>
          </HStack>
          <Spacer />
          {state.isAuthenticated && state.user && (
            <HStack spacing="4">
              <HStack spacing="2">
                <Text size="sm" opacity={0.9}>
                  {state.user.username}
                </Text>
                <Badge colorScheme="whiteAlpha" variant="solid">
                  {ROLE_LABELS[state.user.role]}
                </Badge>
              </HStack>
              <Select
                w="160px"
                size="sm"
                value={state.user.role}
                onChange={handleRoleChange}
                bg="white"
                color="neutral.800"
              >
                {ROLE_OPTIONS.map((r) => (
                  <Option value={r}>{ROLE_LABELS[r]}</Option>
                ))}
              </Select>
              <Button
                size="sm"
                variant="outline"
                colorScheme="whiteAlpha"
                onClick={logout}
                _hover={{ bg: 'rgba(255,255,255,0.1)' }}
              >
                退出
              </Button>
            </HStack>
          )}
        </Flex>
      </Container>
    </Box>
  );
}

function AppRoutes() {
  return (
    <>
      <Route path="/" component={ListPage} />
      <Route path="/detail/:type/:id" component={DetailPage} />
      <Route path="/batch" component={BatchPage} />
      <Route path="*all" component={() => {
        window.location.href = '/';
        return null;
      }} />
    </>
  );
}

function App() {
  return (
    <Box minH="100vh" bg="neutral.50">
      <Header />
      <Container maxW="7xl" py="6">
        <AppRoutes />
      </Container>
    </Box>
  );
}

export default App;
