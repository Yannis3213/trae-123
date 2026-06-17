import type { Component } from 'solid-js';
import * as Hope from '@hope-ui/core';

const HOPE = Hope as any;

const Card: Component<any> = (props) => (
  <HOPE.Box rounded="lg" borderWidth="1px" borderColor="neutral.200" bg="white" shadow="sm" {...props} />
);
(Card as any).displayName = 'Card';

const CardHeader: Component<any> = (props) => (
  <HOPE.Box px="4" py="3" borderBottomWidth="1px" borderBottomColor="neutral.100" {...props} />
);

const CardBody: Component<any> = (props) => <HOPE.Box px="4" py="4" {...props} />;

const Option: Component<any> = HOPE.SelectOption || HOPE.Option;

const TabPanels: Component<any> = (props) => <HOPE.Box {...props} />;

export const Box = HOPE.Box as any;
export const Container = HOPE.Container as any;
export const Flex = HOPE.Flex as any;
export const Heading = HOPE.Heading as any;
export const HStack = HOPE.HStack as any;
export const Text = HOPE.Text as any;
export const Spacer = HOPE.Spacer as any;
export const Button = HOPE.Button as any;
export const Select = HOPE.Select as any;
export const Badge = HOPE.Badge as any;
export const Table = HOPE.Table as any;
export const Thead = HOPE.Thead as any;
export const Tbody = HOPE.Tbody as any;
export const Tr = HOPE.Tr as any;
export const Th = HOPE.Th as any;
export const Td = HOPE.Td as any;
export const Tabs = HOPE.Tabs as any;
export const TabList = HOPE.TabList as any;
export const Tab = HOPE.Tab as any;
export const TabPanel = HOPE.TabPanel as any;
export const Input = HOPE.Input as any;
export const InputGroup = HOPE.InputGroup as any;
export const VStack = HOPE.VStack as any;
export const Alert = HOPE.Alert as any;
export const AlertIcon = HOPE.AlertIcon as any;
export const Modal = HOPE.Modal as any;
export const ModalOverlay = HOPE.ModalOverlay as any;
export const ModalContent = HOPE.ModalContent as any;
export const ModalHeader = HOPE.ModalHeader as any;
export const ModalBody = HOPE.ModalBody as any;
export const ModalFooter = HOPE.ModalFooter as any;
export const ModalCloseButton = HOPE.ModalCloseButton as any;
export const Textarea = HOPE.Textarea as any;
export const FormControl = HOPE.FormControl as any;
export const FormLabel = HOPE.FormLabel as any;
export const Divider = HOPE.Divider as any;
export const Grid = HOPE.Grid as any;
export const GridItem = HOPE.GridItem as any;
export const Tag = HOPE.Tag as any;
export const Checkbox = HOPE.Checkbox as any;
export const SimpleGrid = HOPE.SimpleGrid as any;
export const HopeProvider = HOPE.HopeProvider as any;
export const createLocalStorageManager = (HOPE.createLocalStorageManager ?? undefined) as any;
export const Center = HOPE.Center as any;
export const Icon = HOPE.Icon as any;
export const MenuItem = HOPE.MenuItem as any;
export const Menu = HOPE.Menu as any;
export const MenuContent = HOPE.MenuContent as any;
export const MenuTrigger = HOPE.MenuTrigger as any;
export const Switch = HOPE.Switch as any;
export const Avatar = HOPE.Avatar as any;
export const Spinner = HOPE.Spinner as any;
export const Tooltip = HOPE.Tooltip as any;
export const Popover = HOPE.Popover as any;
export const Drawer = HOPE.Drawer as any;
export const List = HOPE.List as any;
export const ListItem = HOPE.ListItem as any;
export const ListIcon = HOPE.ListIcon as any;
export const Notification = HOPE.Notification as any;
export const Radio = HOPE.Radio as any;
export const RadioGroup = HOPE.RadioGroup as any;
export const Progress = HOPE.Progress as any;
export const CircularProgress = HOPE.CircularProgress as any;
export const CheckboxGroup = HOPE.CheckboxGroup as any;
export const CloseButton = HOPE.CloseButton as any;
export const Breadcrumb = HOPE.Breadcrumb as any;
export const BreadcrumbItem = HOPE.BreadcrumbItem as any;
export const BreadcrumbLink = HOPE.BreadcrumbLink as any;
export const Collapse = HOPE.Collapse as any;
export const Accordion = HOPE.Accordion as any;
export const Image = HOPE.Image as any;
export const IconButton = HOPE.IconButton as any;
export const AspectRatio = HOPE.AspectRatio as any;
export const Anchor = HOPE.Anchor as any;
export const Skeleton = HOPE.Skeleton as any;
export const Kbd = HOPE.Kbd as any;
export const AsyncButton = HOPE.AsyncButton as any;
export { Card, CardHeader, CardBody, Option, TabPanels };
