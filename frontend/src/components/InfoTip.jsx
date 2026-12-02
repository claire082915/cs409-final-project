import { Info } from 'lucide-react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import Tooltip, { TooltipArrow, fitToText } from './Tooltip.jsx'
import '../styles/components/info-tip.css'

// React Aria tooltips don't open on touch screens, so a tap shows the text in a popover
const IS_TOUCH = window.matchMedia('(hover: none)').matches

export default function InfoTip({ text, label }) {
  const icon = <Info size={14} aria-hidden="true" />
  if (IS_TOUCH) {
    return (
      <DialogTrigger>
        <Button className="info-tip" aria-label={label}>
          {icon}
        </Button>
        <Popover ref={fitToText} className="tooltip" placement="bottom" offset={8}>
          <TooltipArrow />
          <Dialog aria-label={label}>
            <span className="tooltip-text">{text}</span>
          </Dialog>
        </Popover>
      </DialogTrigger>
    )
  }
  return (
    <Tooltip text={text}>
      <button type="button" className="info-tip" aria-label={label}>
        {icon}
      </button>
    </Tooltip>
  )
}
