import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Extension } from "@tiptap/react";
import {
  exitSuggestion,
  type SuggestionKeyDownProps,
} from "@tiptap/suggestion";

import { SlashCommandMenu } from "./SlashCommandMenu";
import {
  createSlashCommandExtension,
  type SlashCommandLifecycle,
  type SlashSuggestionProps,
} from "./slashCommandExtension";
import type { SlashCommandItem } from "./slashCommands";

interface SlashSuggestionSession {
  host: HTMLDivElement;
  props: SlashSuggestionProps;
  unmount: () => void;
}

interface SlashCommandPalette {
  extension: Extension;
  menu: ReactNode;
}

export function useSlashCommandPalette(): SlashCommandPalette {
  const menuId = useId();
  const lifecycleRef = useRef<SlashCommandLifecycle | null>(null);
  const sessionRef = useRef<SlashSuggestionSession | null>(null);
  const activeIndexRef = useRef(0);
  const [session, setSession] = useState<SlashSuggestionSession | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  function updateActiveIndex(index: number) {
    activeIndexRef.current = index;
    setActiveIndex(index);
  }

  function closeSession() {
    const currentSession = sessionRef.current;
    sessionRef.current = null;
    setSession(null);
    currentSession?.unmount();
  }

  function selectCommand(item: SlashCommandItem) {
    sessionRef.current?.props.command(item);
  }

  lifecycleRef.current = {
    onStart: (props) => {
      closeSession();
      const host = window.document.createElement("div");
      host.className = "notes-editor__slash-portal";
      const unmount = props.mount(host);
      const nextSession = { host, props, unmount };

      sessionRef.current = nextSession;
      setSession(nextSession);
      updateActiveIndex(0);
    },
    onUpdate: (props) => {
      const currentSession = sessionRef.current;
      if (!currentSession) return;

      const nextSession = { ...currentSession, props };
      const lastAvailableIndex = Math.max(0, props.items.length - 1);
      const nextIndex = Math.min(activeIndexRef.current, lastAvailableIndex);

      sessionRef.current = nextSession;
      setSession(nextSession);
      updateActiveIndex(nextIndex);
    },
    onExit: closeSession,
    onKeyDown: (props: SuggestionKeyDownProps) => {
      const currentSession = sessionRef.current;
      if (!currentSession) return false;

      if (props.event.key === "ArrowDown") {
        props.event.preventDefault();
        const itemCount = currentSession.props.items.length;
        if (itemCount > 0) {
          updateActiveIndex((activeIndexRef.current + 1) % itemCount);
        }
        return true;
      }

      if (props.event.key === "ArrowUp") {
        props.event.preventDefault();
        const itemCount = currentSession.props.items.length;
        if (itemCount > 0) {
          updateActiveIndex(
            (activeIndexRef.current - 1 + itemCount) % itemCount,
          );
        }
        return true;
      }

      if (props.event.key === "Enter") {
        const item = currentSession.props.items[activeIndexRef.current];
        if (!item) return false;
        props.event.preventDefault();
        currentSession.props.command(item);
        return true;
      }

      if (props.event.key === "Escape") {
        props.event.preventDefault();
        exitSuggestion(props.view);
        return true;
      }

      return false;
    },
  };

  const extension = useMemo(
    () =>
      createSlashCommandExtension({
        onStart: (props) => {
          lifecycleRef.current?.onStart(props);
        },
        onUpdate: (props) => {
          lifecycleRef.current?.onUpdate(props);
        },
        onExit: () => {
          lifecycleRef.current?.onExit();
        },
        onKeyDown: (props) => lifecycleRef.current?.onKeyDown(props) ?? false,
      }),
    [],
  );

  useEffect(
    () => () => {
      const currentSession = sessionRef.current;
      sessionRef.current = null;
      currentSession?.unmount();
    },
    [],
  );

  return {
    extension,
    menu: session
      ? createPortal(
          <SlashCommandMenu
            id={menuId}
            items={session.props.items}
            activeIndex={activeIndex}
            retainEditorFocus
            onActiveIndexChange={updateActiveIndex}
            onSelect={selectCommand}
            onDismiss={() => {
              exitSuggestion(session.props.editor.view);
            }}
          />,
          session.host,
        )
      : null,
  };
}
