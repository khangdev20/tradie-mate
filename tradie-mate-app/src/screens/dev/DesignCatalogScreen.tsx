// Dev-only catalogue of the mobile design system (src/components/ds).
// Sample copy mirrors the Claude Design artboards. Not shipped in release builds.
import React, { useState } from 'react'
import { ScrollView, View } from 'react-native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { AppTabParamList, ProfileStackParamList } from '../../app/navigation/types'
import { ThemeProvider, makeStyles, useTheme, type SchemePreference, type Palette } from '@tradiemate/ui-native'
import {
  AmountField,
  AmountSummary,
  AppText,
  Avatar,
  Banner,
  BarChart,
  BottomTabBar,
  BrandMark,
  Button,
  Card,
  ChatBubble,
  ChipGroup,
  DayPicker,
  DEFAULT_TABS,
  Divider,
  EmptyState,
  ExpandableOption,
  Fab,
  FieldRow,
  HeroValue,
  Icon,
  ICON_NAMES,
  IconButton,
  InboxItem,
  KeyValue,
  LargeTitle,
  LineItem,
  ListGroup,
  ListRow,
  NavHeader,
  NumberPad,
  OtpInput,
  PhoneField,
  PhotoStrip,
  Pill,
  ProgressSegments,
  ScanFrame,
  SearchField,
  SectionLabel,
  SegmentedControl,
  SelectableRow,
  SignaturePad,
  SlideAction,
  StatStrip,
  StatusText,
  SwitchRow,
  TapToPayStatus,
  TextField,
  type TapToPayState,
} from '@tradiemate/ui-native'

type CatalogNavigation = NativeStackScreenProps<ProfileStackParamList, 'DesignCatalog'>['navigation']

export function DesignCatalogScreen({ navigation }: { navigation?: CatalogNavigation }) {
  const [scheme, setScheme] = useState<SchemePreference>('light')
  return (
    <ThemeProvider scheme={scheme}>
      <Catalog scheme={scheme} onScheme={setScheme} navigation={navigation} />
    </ThemeProvider>
  )
}

const SWATCHES: Array<keyof Palette> = [
  'bg',
  'fill',
  'fillSoft',
  'text',
  'textMuted',
  'hairline',
  'accent',
  'accentText',
  'warnText',
  'dangerText',
  'ctaTint',
  'warnTint',
  'dangerTint',
]

function Catalog({
  scheme,
  onScheme,
  navigation,
}: {
  scheme: SchemePreference
  onScheme: (s: SchemePreference) => void
  navigation?: CatalogNavigation
}) {
  const styles = useStyles()
  const { colors, type } = useTheme()
  const tabs = navigation?.getParent<BottomTabNavigationProp<AppTabParamList>>()

  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('week')
  const [toggles, setToggles] = useState({ tap: true, gst: true, payments: true, docs: false })
  const [category, setCategory] = useState<string | null>('materials')
  const [days, setDays] = useState([true, true, true, true, true, true, false])
  const [picked, setPicked] = useState<Record<string, boolean>>({ sarah: true, mark: true })
  const [open, setOpen] = useState<string | null>('cash')
  const [phone, setPhone] = useState('412 345 678')
  const [search, setSearch] = useState('')
  const [job, setJob] = useState('Blocked drain, Kitchen')
  const [amount, setAmount] = useState('286.00')
  const [code, setCode] = useState('4829')
  const [pay, setPay] = useState<TapToPayState>('ready')
  const [slides, setSlides] = useState(0)

  const payCopy: Record<TapToPayState, [string, string]> = {
    ready: ['Ready for payment', 'Hold a card, phone or watch near the top of this phone.'],
    reading: ['Reading card…', 'Keep it there for a moment.'],
    done: ['Payment received', 'Receipt sent to Sarah by text.'],
    failed: ['Card declined', 'Ask for another card or try another way to pay.'],
  }

  return (
    <View style={styles.root}>
      <NavHeader title="Design catalog" onLeadingPress={navigation?.goBack} leading={navigation ? 'back' : 'none'} />
      <ScrollView contentContainerStyle={styles.content}>
        <SegmentedControl
          accessibilityLabel="Colour scheme"
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
          value={scheme}
          onChange={onScheme}
        />

        {navigation ? (
          <Group title="New screens (prototype)">
            <ListGroup>
              <ListRow title="Expenses" chevron onPress={() => navigation.navigate('Expenses')} />
              <ListRow title="Add expense" chevron onPress={() => navigation.navigate('AddExpense')} />
              <ListRow title="Tax report" chevron onPress={() => navigation.navigate('TaxReport')} />
              <ListRow title="New quote" chevron onPress={() => tabs?.navigate('Invoices', { screen: 'Quote', initial: false })} />
              <ListRow title="Get paid" chevron onPress={() => navigation.navigate('PayoutSetup')} />
              <ListRow title="Ready for jobs" chevron onPress={() => navigation.navigate('Readiness')} />
              <ListRow title="Invite customers" chevron onPress={() => navigation.navigate('Invite')} />
              <ListRow title="Account" chevron onPress={() => navigation.navigate('Account')} />
              <ListRow title="Settings" chevron onPress={() => navigation.navigate('Settings')} />
              <ListRow title="Your website" chevron onPress={() => navigation.navigate('Website')} />
              <ListRow title="Other ways to pay" chevron onPress={() => tabs?.navigate('Invoices', { screen: 'PayOptions', initial: false })} />
              <ListRow title="Knock-off" chevron onPress={() => tabs?.navigate('Jobs', { screen: 'Knockoff', initial: false })} />
              <ListRow title="Money owed" chevron onPress={() => tabs?.navigate('Jobs', { screen: 'Backlog', initial: false })} />
              <ListRow title="Deadlines" chevron onPress={() => tabs?.navigate('Jobs', { screen: 'Deadlines', initial: false })} />
              <ListRow title="Snap a docket" chevron onPress={() => tabs?.navigate('Invoices', { screen: 'SnapDocket', initial: false })} />
              <ListRow title="Collect payment (cash)" chevron onPress={() => tabs?.navigate('Invoices', { screen: 'CashPaid', initial: false })} />
              <ListRow title="Offline" chevron divider={false} onPress={() => navigation.navigate('Offline')} />
            </ListGroup>
          </Group>
        ) : null}

        <Group title="Colours">
          <View style={styles.swatches}>
            {SWATCHES.map((k) => (
              <View key={k} style={styles.swatch}>
                <View style={[styles.swatchChip, { backgroundColor: colors[k] }]} />
                <AppText variant="micro" tone="muted" weight="400">
                  {k}
                </AppText>
              </View>
            ))}
          </View>
        </Group>

        <Group title="Type">
          {(Object.keys(type) as Array<keyof typeof type>).map((v) => (
            <AppText key={v} variant={v} numberOfLines={1}>
              {v} · $1,240
            </AppText>
          ))}
        </Group>

        <Group title="Icons">
          <View style={styles.icons}>
            {ICON_NAMES.map((n) => (
              <View key={n} style={styles.iconCell} accessible accessibilityLabel={n}>
                <Icon name={n} />
                <AppText variant="micro" tone="subtle" weight="400" numberOfLines={1}>
                  {n}
                </AppText>
              </View>
            ))}
          </View>
        </Group>

        <Group title="Buttons">
          <Button label="Collect payment" />
          <Button label="Get signature" variant="secondary" />
          <Button label="Navigate" icon="navigate" size="md" />
          <Button label="Loading" loading />
          <Button label="Disabled" disabled />
          <View style={styles.inline}>
            <Button label="+ Add item" variant="text" />
            <Button label="Create quote" variant="text" role="link" />
          </View>
          <View style={styles.inline}>
            <IconButton icon="search" accessibilityLabel="Search jobs and customers" />
            <IconButton icon="phone" appearance="soft" accessibilityLabel="Call Sarah" />
            <Fab accessibilityLabel="New job" floating={false} />
          </View>
        </Group>

        <Group title="Headers">
          <LargeTitle
            eyebrow="Tuesday 24 November"
            eyebrowRight={<StatusText label="Online" emphasis="quiet" size="sm" />}
            title="Good morning, Dave"
          />
          <LargeTitle title="Inbox" right={<Button label="Mark all read" variant="text" size="sm" />} />
          <LargeTitle title="Customers" subtitle="38 customers · 12 on the app" />
        </Group>

        <Group title="Cards & figures">
          <Banner
            layout="strip"
            tone="positive"
            icon="moon"
            title="Knock-off 4:30 PM"
            trailingText="8 h 30 min to go"
            onPress={() => {}}
          />
          <StatStrip
            items={[
              { value: '3', label: 'Jobs' },
              { value: '2', label: 'To invoice' },
              { value: '$1,240', label: 'Expected' },
            ]}
          />
          <Card padding="lg">
            <HeroValue label="Next job" value="8:00" suffix="AM" />
            <AppText variant="headline" style={styles.mt16}>
              Blocked drain, Kitchen
            </AppText>
            <AppText variant="bodySm" tone="muted" style={styles.mt4}>
              14 Cleveland St, Paddington{'\n'}Sarah K. · 18 min away · 1 hr job
            </AppText>
            <Button label="Navigate" icon="navigate" size="md" style={styles.mt16} />
            <Button label="Call Sarah" variant="text" size="sm" style={styles.center} />
          </Card>
          <HeroValue size="display" label="Earned this week, incl. GST" value="$1,880" delta="+12% on last week" />
          <Card tone="soft">
            <HeroValue label="Your checklist" value="4 of 7 ready" />
            <ProgressSegments
              style={styles.mt12}
              accessibilityLabel="4 of 7 ready"
              items={['positive', 'positive', 'positive', 'positive', 'warning', 'danger', 'todo']}
            />
          </Card>
          <Banner tone="danger" title="Police check has expired" message="New jobs are paused until you upload a current one." />
          <Banner tone="warning" title="White Card expires in 14 days" message="Renew to keep receiving jobs." />
          <Banner tone="neutral" dot title="You're offline" message="Your jobs and invoices still work. 4 changes will sync when you're back in range." />
        </Group>

        <Group title="Lists">
          <SectionLabel label="Later today" />
          <ListGroup>
            <ListRow
              leading={<AppText variant="bodySm" tone="muted" style={styles.timeCol}>11:00 AM</AppText>}
              title="Hot water swap"
              subtitle="Bondi · Mark T."
              onPress={() => {}}
            />
            <ListRow
              leading={<AppText variant="bodySm" tone="muted" style={styles.timeCol}>2:30 PM</AppText>}
              title="Tap leak, Bathroom"
              subtitle="Randwick · Ella R."
              divider={false}
            />
          </ListGroup>
          <ListGroup>
            <ListRow size="lg" title="Plumbing licence" subtitle="QBCC · to 14 Aug 2027" trailing={<StatusText label="Checked" tone="positive" />} />
            <ListRow size="lg" title="White Card" subtitle="to 7 Dec 2026" trailing={<StatusText label="14 days left" tone="warning" />} />
            <ListRow size="lg" title="Police check" subtitle="Expired 30 Sep 2026" trailing={<StatusText label="Expired" tone="danger" />} />
            <ListRow size="lg" title="Payout account" subtitle="Where customer payments go" trailing={<StatusText label="To do" tone="neutral" />} chevron onPress={() => {}} />
          </ListGroup>
          <ListGroup>
            <ListRow leading={<Avatar name="Sarah Nguyen" />} title="Sarah Nguyen" subtitle="INV-0045 · Hot water swap" value="$560.00" />
            <ListRow
              leading={<Avatar name="Mitchell Reid" />}
              title="Mitchell Reid"
              subtitle="Overdue 3 days"
              subtitleTone="warning"
              value="$420.00"
            />
            <ListRow title="Bunnings Warehouse" subtitle="Tue 24 Nov · Materials" value="$128.50" valueCaption="GST $11.68" />
            <ListRow leading={<Icon name="document" color={colors.textMuted} />} title="Documents" chevron onPress={() => {}} />
            <ListRow title="Xero" value="Connected" valueTone="accent" divider={false} />
          </ListGroup>
          <SectionLabel label="Today" />
          <ListGroup>
            <InboxItem
              unread
              title="New job assigned"
              body="Hot water service, Milton · 1:00 PM"
              time="2 min"
              actions={
                <>
                  <Button label="Accept" size="sm" fullWidth={false} />
                  <Button label="View details" variant="secondary" size="sm" fullWidth={false} />
                </>
              }
            />
            <InboxItem title="Payment received · $308.00" body="Leaking tap, Toowong" time="7:40 AM" divider={false} />
          </ListGroup>
        </Group>

        <Group title="Controls">
          <SegmentedControl
            accessibilityLabel="Earnings period"
            options={[
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year' },
            ]}
            value={period}
            onChange={setPeriod}
          />
          <ListGroup>
            <SwitchRow title="Take card payments on this phone" value={toggles.tap} onValueChange={(v) => setToggles({ ...toggles, tap: v })} />
            <SwitchRow
              title="Add GST to invoices"
              subtitle="Turn off if not registered for GST"
              value={toggles.gst}
              onValueChange={(v) => setToggles({ ...toggles, gst: v })}
            />
            <SwitchRow title="Document reminders" value={toggles.docs} onValueChange={(v) => setToggles({ ...toggles, docs: v })} divider={false} />
          </ListGroup>
          <ChipGroup
            accessibilityLabel="Category"
            options={[
              { value: 'materials', label: 'Materials' },
              { value: 'fuel', label: 'Fuel' },
              { value: 'tools', label: 'Tools' },
              { value: 'phone', label: 'Phone' },
              { value: 'other', label: 'Other' },
            ]}
            value={category}
            onChange={setCategory}
          />
          <DayPicker value={days} onChange={setDays} />
          <ListGroup>
            {[
              ['sarah', 'Sarah Kowalski', 'Paddington · 4 jobs'],
              ['mark', 'Mark Dunn', 'Toowong · 2 jobs'],
              ['priya', 'Priya Nair', 'Indooroopilly · 3 jobs'],
            ].map(([id, name, meta]) => (
              <SelectableRow
                key={id}
                title={name}
                subtitle={meta}
                selected={!!picked[id]}
                onToggle={() => setPicked({ ...picked, [id]: !picked[id] })}
              />
            ))}
          </ListGroup>
          <View>
            <ExpandableOption
              icon="qr"
              title="Show QR code"
              subtitle="Customer scans with their phone"
              expanded={open === 'qr'}
              onToggle={() => setOpen(open === 'qr' ? null : 'qr')}
            >
              <AppText variant="label" tone="muted" align="center">
                Ask Sarah to scan this
              </AppText>
            </ExpandableOption>
            <ExpandableOption
              icon="cash"
              title="Cash"
              subtitle="Record cash you've been handed"
              expanded={open === 'cash'}
              onToggle={() => setOpen(open === 'cash' ? null : 'cash')}
            >
              <AmountField value={amount} onChangeText={setAmount} accessibilityLabel="Cash received" caption="Change to give back $0.00" />
              <Button label="Mark as paid in cash" style={styles.mt12} />
            </ExpandableOption>
          </View>
        </Group>

        <Group title="Forms">
          <PhoneField label="Mobile number" value={phone} onChangeText={setPhone} hint="We will text you a 6 digit code." />
          <SearchField accessibilityLabel="Search customers" placeholder="Search name or suburb" value={search} onChangeText={setSearch} />
          <TextField label="Email" placeholder="you@business.com.au" keyboardType="email-address" error="Enter a valid email address" />
          <View>
            <FieldRow label="Customer" value="Sarah Kowalski" onPress={() => {}} />
            <FieldRow label="Job">
              <TextField accessibilityLabel="Job" value={job} onChangeText={setJob} containerStyle={styles.mt4} />
            </FieldRow>
            <FieldRow label="Total, including GST · check this" value="$286.00" large highlight onPress={() => {}} />
            <FieldRow label="GST" value="$26.00" valueTone="accent" note="Worked out for you" />
            <FieldRow label="Photos" divider={false}>
              <PhotoStrip photos={[]} onAdd={() => {}} />
            </FieldRow>
          </View>
          <AmountField value={amount} onChangeText={setAmount} accessibilityLabel="Quote amount" caption="Includes GST $26.00" />
          <OtpInput value={code} />
          <NumberPad
            onDigit={(d) => setCode((c) => (c.length < 6 ? c + d : c))}
            onDelete={() => setCode((c) => c.slice(0, -1))}
          />
        </Group>

        <Group title="Money">
          <ListGroup>
            <LineItem name="Call-out fee" detail="1 × $90.00" amount="$90.00" />
            <LineItem name="Labour" detail="1.5 hrs × $95.00" amount="$142.50" />
            <LineItem name="Pipe fitting" detail="1 × $27.50" amount="$27.50" />
          </ListGroup>
          <AmountSummary
            lines={[
              { label: 'Subtotal', value: '$260.00' },
              { label: 'GST (10%)', value: '$26.00' },
            ]}
            total="$286.00"
            note="Syncs to Xero when paid"
          />
          <Card>
            <KeyValue label="GST collected" value="$4,785" />
            <KeyValue label="GST on purchases" value="$1,426" />
            <KeyValue label="GST to pay the ATO" value="$3,359" strong divider={false} />
          </Card>
          <BarChart
            accessibilityLabel="Earnings by day this week. Highest Friday, $560."
            labels={['T', 'W', 'T', 'F', 'S', 'S', 'M']}
            values={[180, 420, 260, 560, 340, 0, 120]}
          />
        </Group>

        <Group title="Payment & signing">
          <SegmentedControl
            accessibilityLabel="Tap to pay state"
            options={[
              { value: 'ready', label: 'Ready' },
              { value: 'reading', label: 'Reading' },
              { value: 'done', label: 'Done' },
              { value: 'failed', label: 'Failed' },
            ]}
            value={pay}
            onChange={setPay}
          />
          <TapToPayStatus state={pay} headline={payCopy[pay][0]} message={payCopy[pay][1]} />
          <View style={styles.signature}>
            <SignaturePad signerName="Sarah Kowalski" />
          </View>
          <SlideAction label="Slide to start commute" onComplete={() => setSlides((n) => n + 1)} />
          <AppText variant="caption" tone="muted">
            Slide completed {slides} times
          </AppText>
        </Group>

        <Group title="Bits and pieces">
          <View style={styles.inline}>
            <Avatar name="Sarah Kowalski" />
            <Avatar name="Sarah Kowalski" size={52} tone="strong" />
            <Pill label="18 min · 7.4 km" />
          </View>
          <BrandMark />
          <ChatBubble
            accessibilityLabelPrefix="Auto-reply preview"
            text="Hi, it's Dave. I've knocked off for the day and will reply tomorrow morning."
          />
          <ScanFrame title="Receipt scanned" message="Check the details below" />
          <Divider label="or" />
          <EmptyState icon="search" title="No customers match your search." actionLabel="Invite customers" onActionPress={() => {}} />
        </Group>

        <Group title="Tab bar">
          <BottomTabBar items={DEFAULT_TABS} activeKey="today" onSelect={() => {}} />
        </Group>
      </ScrollView>
    </View>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles()
  return (
    <View style={styles.group}>
      <AppText variant="subtitle" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  content: { padding: t.size.screenPadding, gap: t.space.xxl, paddingBottom: 64 },
  group: { gap: t.space.m },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space.m, flexWrap: 'wrap' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  swatch: { width: 72, gap: t.space.xs },
  swatchChip: { height: 40, borderRadius: t.radius.control, borderWidth: 1, borderColor: t.colors.hairline },
  icons: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space.m },
  iconCell: { width: '25%', alignItems: 'center', gap: t.space.xs },
  timeCol: { width: 72 },
  signature: { height: 260 },
  center: { alignSelf: 'center' },
  mt4: { marginTop: t.space.xs },
  mt12: { marginTop: t.space.sm },
  mt16: { marginTop: t.space.m },
}))
