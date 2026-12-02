import { useEffect, useRef, useState } from 'react'
import {
  ComboBox,
  Group,
  Header,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
} from 'react-aria-components'
import { Package, Search } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { apiFetch } from '../lib/api.js'
import Avatar from './Avatar.jsx'
import BorrowItemDialog from './BorrowItemDialog.jsx'
import '../styles/components/form-controls.css'
import '../styles/components/topbar-search.css'

// Wait for a pause in typing so each keystroke doesn't send a request
const DEBOUNCE_MS = 300
const IS_MAC = navigator.userAgent.includes('Mac')

function ItemThumb({ photo }) {
  return (
    <span className="search-thumb">
      {photo ? <img src={photo} alt="" /> : <Package size={15} aria-hidden="true" />}
    </span>
  )
}

function ItemOption({ item }) {
  const ownerName = item.owner?.displayName || item.owner?.username || 'Community member'
  return (
    <ListBoxItem id={`item-${item._id}`} textValue={item.name} className="field-option">
      <ItemThumb photo={item.photos[0]} />
      <span className="search-text">
        <strong className="truncate">{item.name}</strong>
        <small className="truncate">
          {ownerName}
          {item.available === false && ' · Lent'}
        </small>
      </span>
    </ListBoxItem>
  )
}

function PersonOption({ person }) {
  return (
    <ListBoxItem
      id={`person-${person.username}`}
      textValue={person.displayName}
      href={`/profile/${encodeURIComponent(person.username)}`}
      className="field-option"
    >
      <Avatar
        photo={person.photo}
        name={person.displayName}
        username={person.username}
        className="search-person-avatar"
      />
      <span className="search-text">
        <strong className="truncate">{person.displayName}</strong>
        <small className="truncate">@{person.username}</small>
      </span>
    </ListBoxItem>
  )
}

export default function TopbarSearch() {
  const navigate = useNavigate()
  const inputRef = useRef(null)
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  // Each page mounts its own top bar, so the results page refills the box from the address
  const [query, setQuery] = useState(pathname === '/search' ? (searchParams.get('q') ?? '') : '')
  const [results, setResults] = useState(null)
  const [selectedItem, setSelectedItem] = useState(null)
  // The results page already searched for the word from the address, so the box waits for typing
  const hasTyped = useRef(false)

  const typeQuery = (value) => {
    hasTyped.current = true
    setQuery(value)
  }

  // Enter with no result highlighted opens the full results page instead
  const openResultsPage = (event) => {
    const hasHighlightedResult = event.currentTarget.getAttribute('aria-activedescendant')
    if (event.key !== 'Enter' || !query.trim() || hasHighlightedResult) {
      return
    }
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
    event.currentTarget.blur()
  }

  useEffect(() => {
    const focusSearch = (event) => {
      const hasShortcutModifier = IS_MAC ? event.metaKey : event.ctrlKey
      if (hasShortcutModifier && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed || !hasTyped.current) {
      return
    }
    let isCurrent = true
    const timer = setTimeout(() => {
      apiFetch(`search?q=${encodeURIComponent(trimmed)}`)
        .then((data) => isCurrent && setResults({ query: trimmed, ...data }))
        .catch((error) => isCurrent && setResults({ query: trimmed, items: [], people: [], error }))
    }, DEBOUNCE_MS)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [query])

  // Results for older text stay hidden until the latest search comes back
  const trimmedQuery = query.trim()
  const currentResults = results?.query === trimmedQuery ? results : null
  const items = currentResults?.items ?? []
  const people = currentResults?.people ?? []

  // Picking an item opens the borrow popup, people are links so they open on their own
  const openItem = (key) => {
    const item = items.find((candidate) => `item-${candidate._id}` === key)
    if (item) {
      setSelectedItem(item)
      setQuery('')
    }
  }

  return (
    <>
      <ComboBox
        className="app-search"
        aria-label="Search items or people"
        inputValue={query}
        onInputChange={typeQuery}
        selectedKey={null}
        onSelectionChange={openItem}
        // Results are already filtered by the search
        defaultFilter={() => true}
        allowsCustomValue
        allowsEmptyCollection
      >
        <Group className="app-search-field">
          <Search size={16} aria-hidden="true" />
          <Input ref={inputRef} placeholder="Search items or people" onKeyDown={openResultsPage} />
          <kbd>{IS_MAC ? '⌘ K' : 'Ctrl K'}</kbd>
        </Group>
        <Popover className="field-popover search-popover" placement="bottom start">
          <ListBox
            className="field-list"
            renderEmptyState={() =>
              currentResults && (
                <p className="field-empty">
                  {currentResults.error?.message ??
                    `No items or people match "${currentResults.query}"`}
                </p>
              )
            }
          >
            {items.length > 0 && (
              <ListBoxSection>
                <Header className="search-heading">Items</Header>
                {items.map((item) => (
                  <ItemOption key={item._id} item={item} />
                ))}
              </ListBoxSection>
            )}
            {people.length > 0 && (
              <ListBoxSection>
                <Header className="search-heading">People</Header>
                {people.map((person) => (
                  <PersonOption key={person.username} person={person} />
                ))}
              </ListBoxSection>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
      {selectedItem && (
        <BorrowItemDialog
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onSent={(message) => {
            toast.success(message)
            setSelectedItem(null)
          }}
        />
      )}
    </>
  )
}
