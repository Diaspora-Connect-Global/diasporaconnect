'use client';

import React, { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { PersonalDetailsContent } from './PersonalDetailsContent';
import WorkExperience from './WorkExperience';
import EducationContent from './EducationContent';
import { Profile } from '@/services/gql/profile';

interface AboutContentProps {
  userId: string;
    isOwnProfile:boolean;
    userData: Profile | undefined
    

}

export default function AboutContent({ userId, isOwnProfile =false,userData }: AboutContentProps) {
  const t = useTranslations('profile.navigation');
  const [activeSubTab, setActiveSubTab] = useState("personal-details");

  const aboutSubTabs = [
    { id: 'personal-details', label: t('personalDetails') },
    { id: 'work-experience', label: t('workExperience') },
    { id: 'education', label: t('education') },
  ];

  // Ids are unique per instance: some layouts render this component twice (one copy hidden per breakpoint).
  const idBase = useId();
  const tabId = (id: string) => `${idBase}-tab-${id}`;
  const panelId = `${idBase}-panel`;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Tabs pattern: one tab stop (the selected tab); arrow keys, Home and End move between tabs.
  // Both arrow pairs work because the tabs are a row on phones and a column on desktop.
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = aboutSubTabs.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = index === last ? 0 : index + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = index === 0 ? last : index - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveSubTab(aboutSubTabs[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div className="lg:flex ">
        {/* Left Column - Vertical Tabs */}
        <div role="tablist" aria-label={t('about')} className="lg:w-[12vw] h-full flex lg:flex-col ">
          {aboutSubTabs.map((tab, index) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={tabId(tab.id)}
                aria-selected={active}
                aria-controls={panelId}
                tabIndex={active ? 0 : -1}
                className={`w-full border-t text-left lg:p-3 p-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand ${
                  active ? 'text-brand border-b-2 border-b-border-brand ' : ''
                }`}
                onClick={() => setActiveSubTab(tab.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                <span className="text-sm font-medium">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Column - Content */}
        <div
          role="tabpanel"
          id={panelId}
          aria-labelledby={tabId(activeSubTab)}
          tabIndex={0}
          className="flex-1 border-l p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-brand"
        >
          {activeSubTab === 'personal-details' && (
            <PersonalDetailsContent isOwnProfile={isOwnProfile} userId= {userId} userData={userData} />
          )}
          {activeSubTab === 'work-experience' && (
            <WorkExperience  isOwnProfile={isOwnProfile} userId= {userId} />
          )}
          {activeSubTab === 'education' && (
            <EducationContent isOwnProfile={isOwnProfile} userId= {userId} />
          )}
        </div>
      </div>
    </>
  );
}