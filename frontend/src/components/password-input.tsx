import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { Input, type InputProps } from './ui/input';
import { Button } from './ui/button';

// Password field with an eye toggle that shows or hides the typed value.
// The toggle stays in the tab order so keyboard users can reach it.
const t = ui.common.auth;

export const PasswordInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const label = visible ? t.hidePassword : t.showPassword;
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={cn('pr-11', className)}
          {...props}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={visible}
          title={label}
          onClick={() => setVisible((v) => !v)}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
