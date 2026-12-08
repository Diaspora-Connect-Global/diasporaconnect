'use client';

import React, { Fragment, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { ButtonType3 } from '../custom/button';
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from '@/components/ui/accordionA';
import { AddWorkExperienceModal } from './modals/AddWorkExperienceModal';
import { ConfirmationModal } from '@/components/custom/confirmationModal';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { ButtonType2 } from '@/components/custom/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from 'next-intl';
import { useQuery, useMutation } from '@apollo/client/react';
import { useTaxonomyLabels } from '@/lib/profileTaxonomy';
import { isSkillSectorInvalid } from '@/lib/taxonomySuggest';
import { SkillPicker } from '@/components/taxonomy/SkillPicker';
import { useProfileTaxonomy } from '@/services/gql/peopleDirectory';
import { 
    ADD_SKILLS, 
    AddSkillsResponse, 
    GET_MY_SKILLS, 
    GET_USER_SKILLS, 
    GetUserSkillsResponse, 
    REMOVE_SKILL, 
    RemoveSkillResponse 
} from '@/services/gql/skills';
import { 
    GET_MY_WORK_EXPERIENCE, 
    GET_USER_WORK_EXPERIENCE, 
    GetUserWorkExperienceResponse, 
    WorkExperience 
} from '@/services/gql/work_experience';

interface Skill {
    id: string;
    name: string;
}

interface Experience {
    id: string;
    company: string;
    role: string;
    startDate: string;
    endDate: string;
    contract: boolean;
    skills: string[];
    description: string;
}

interface Option {
    id: string;
    label: string;
    /** Sector the skill was picked under (sent as `sectorCode`). */
    sectorCode?: string;
}

// Skills Section Skeleton
function SkillsSkeleton() {
    return (
        <div className="flex flex-wrap gap-2 mb-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-8 w-20 rounded-xl" />
            ))}
        </div>
    );
}

// Work Experience Skeleton
function WorkExperienceSkeleton() {
    return (
        <div className="space-y-6">
            {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-3">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-5 w-64" />
                    <Skeleton className="h-4 w-32" />
                    <div className="flex flex-wrap gap-2 mt-3">
                        {[1, 2, 3].map((j) => (
                            <Skeleton key={j} className="h-7 w-16 rounded-xl" />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

interface WorkExperienceContentProps {
  userId: string;
  isOwnProfile: boolean;
}

export default function WorkExperiencePage({ userId, isOwnProfile  }: WorkExperienceContentProps) {
    const t = useTranslations('profile.workExperience');
    const tCommon = useTranslations('common');
    const tActions = useTranslations('actions');
    const tPicker = useTranslations('taxonomyPicker');
    
    const [showSkillModal, setShowSkillModal] = useState(false);
    const [showExperienceModal, setShowExperienceModal] = useState(false);
    const [selectedSkills, setSelectedSkills] = useState<Option[]>([]);
    const [removeSkillModalOpen, setRemoveSkillModalOpen] = useState(false);
    const [skillIdToRemove, setSkillIdToRemove] = useState<string | null>(null);
    const [isRemovingSkill, setIsRemovingSkill] = useState(false);

    // Determine which query to use based on isOwnProfile
    const isMyProfile = isOwnProfile;

    // GraphQL Queries - Conditionally load based on profile ownership
    const { data: workExpData, loading: workExpLoading, refetch: refetchWorkExp } = useQuery<GetUserWorkExperienceResponse>(
        isOwnProfile ? GET_MY_WORK_EXPERIENCE : GET_USER_WORK_EXPERIENCE,
        {
            variables: isOwnProfile ? undefined : { userId },
            skip: !userId
        }
    );
    
    const { data: skillsData, loading: skillsLoading, refetch: refetchSkills } = useQuery<GetUserSkillsResponse>(
        isOwnProfile ? GET_MY_SKILLS : GET_USER_SKILLS,
        {
            variables: isOwnProfile ? undefined : { userId },
            skip: !userId
        }
    );

    // GraphQL Mutations - Only available for own profile
    const [addSkillsMutation, { loading: addingSkills }] = useMutation<AddSkillsResponse>(ADD_SKILLS, {
        onCompleted: () => {
            refetchSkills();
            setSelectedSkills([]);
            setShowSkillModal(false);
        },
        onError: (error) => {
            console.error('Error adding skill:', error);
            alert(isSkillSectorInvalid(error) ? tPicker('skillSectorInvalid') : 'Failed to add skill. Please try again.');
        }
    });

    const [removeSkillMutation] = useMutation<RemoveSkillResponse>(REMOVE_SKILL, {
        onCompleted: () => {
            refetchSkills();
        },
        onError: (error) => {
            console.error('Error removing skill:', error);
            alert('Failed to remove skill. Please try again.');
        }
    });

    // Transform GraphQL data to component format
    const skills: Skill[] = skillsData?.getUserSkills.skills.map(skill => ({
        id: skill.id,
        name: skill.skillName
    })) || [];

    // New skills come from the fixed list (codes served by user-service, which
    // refuses anything else); chips show the translated label. Skills saved
    // before the list existed are free text and shown as written.
    const taxonomyLabels = useTaxonomyLabels();
    const taxonomy = useProfileTaxonomy({ skip: !isOwnProfile || !showSkillModal });
    // Skills already on the profile are not offered again.
    const haveSkillCodes = useMemo(
        () => new Set((skillsData?.getUserSkills.skills ?? []).map((s) => s.skillName)),
        [skillsData],
    );

    const experiences: Experience[] = workExpData?.getUserWorkExperience.workExperience.map((exp: WorkExperience) => {
        const startDate = formatDate(exp.startDate);
        const endDate = exp.currentlyWorking ? 'Present' : formatDate(exp.endDate || '');
        
        return {
            id: exp.id,
            company: exp.companyName,
            role: exp.role,
            startDate,
            endDate,
            contract: exp.employmentType === 'CONTRACT',
            skills: exp.skills ? exp.skills.split(',').map(s => s.trim()) : [],
            description: exp.jobDescription || ''
        };
    }) || [];

    // Helper function to format dates
    function formatDate(dateString: string): string {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }

    // Add skills handler - only for own profile
    const addSkills = async () => {
        if (!isOwnProfile || selectedSkills.length === 0) return;

        try {
            const result = await addSkillsMutation({
                variables: {
                    input: {
                        skills: selectedSkills.map(skill => ({
                            skillName: skill.id, // the code, never the translated label
                            proficiencyLevel: 'intermediate', // Default level
                            // The sector it was picked under; left out, the server uses the skill's home sector.
                            ...(skill.sectorCode ? { sectorCode: skill.sectorCode } : {})
                        }))
                    }
                }
            });
            // A refused mutation can RESOLVE with errors (errorPolicy 'all'): say why, in the person's language.
            if (isSkillSectorInvalid((result as { error?: unknown } | undefined)?.error ?? result)) {
                alert(tPicker('skillSectorInvalid'));
            }
        } catch (error) {
            console.error('Error in addSkills:', error);
        }
    };

    // Remove skill - open confirmation modal
    const handleRemoveSkillClick = (skillId: string) => {
        if (!isOwnProfile) return;
        setSkillIdToRemove(skillId);
        setRemoveSkillModalOpen(true);
    };

    const handleRemoveSkillConfirm = async () => {
        if (!skillIdToRemove) return;
        setIsRemovingSkill(true);
        try {
            await removeSkillMutation({
                variables: {
                    input: { skillId: skillIdToRemove }
                }
            });
            setRemoveSkillModalOpen(false);
            setSkillIdToRemove(null);
        } catch (error) {
            console.error('Error in handleRemoveSkill:', error);
        } finally {
            setIsRemovingSkill(false);
        }
    };

    // Handle modal close and refetch
    const handleExperienceModalClose = () => {
        setShowExperienceModal(false);
        refetchWorkExp();
    };

    const handleSkillModalClose = () => {
        setShowSkillModal(false);
        setSelectedSkills([]);
    };

    return (
        <>
            <div className="mx-auto font-sans">
                {/* Skills Section */}
                <section className="mb-10">
                    <h2 className="font-bold mb-4">{t('skill')}</h2>
                    
                    {skillsLoading ? (
                        <SkillsSkeleton />
                    ) : (
                        <div className="flex flex-wrap gap-2 mb-2">
                            {skills.map((skill) => (
                                <span
                                    key={skill.id}
                                    className={`px-2 py-1 max-w-full break-words text-text-brand text-center border rounded-xl text-sm font-medium ${
                                        isOwnProfile ? 'cursor-pointer hover:bg-gray-50' : ''
                                    }`}
                                    onClick={isOwnProfile ? () => handleRemoveSkillClick(skill.id) : undefined}
                                    title={isOwnProfile ? "Click to remove" : undefined}
                                >
                                    {taxonomyLabels.skill(skill.name)}
                                </span>
                            ))}
                            
                            {/* Only show Add Skill button for own profile */}
                            {isOwnProfile && (
                                <ButtonType3
                                    onClick={() => setShowSkillModal(true)}
                                    className="flex items-center gap-1 px-2 py-1 text-text-brand font-medium text-sm rounded-full transition"
                                >
                                    <Plus className="w-4 h-4" />
                                    {t('addSkill')}
                                </ButtonType3>
                            )}
                        </div>
                    )}
                </section>

                {/* Work Experience Section */}
                <section>
                    <h2 className="font-bold mb-4">{t('title')}</h2>
                    
                    {/* Only show Add Experience button for own profile */}
                    {isOwnProfile && (
                        <ButtonType3
                            onClick={() => setShowExperienceModal(true)}
                            className="flex items-center gap-1 mb-6 text-text-brand font-medium text-sm"
                        >
                            <Plus className="w-4 h-4" />
                            {t('addExperience')}
                        </ButtonType3>
                    )}

                    {workExpLoading ? (
                        <WorkExperienceSkeleton />
                    ) : experiences.length === 0 ? (
                        <p className="text-text-secondary text-sm">
                            {isOwnProfile 
                                ? 'No work experience added yet.' 
                                : 'This user has not added any work experience yet.'}
                        </p>
                    ) : (
                        <Accordion type="single" collapsible className="w-full">
                            {experiences.map((exp, idx) => (
                                <Fragment key={idx}>
                                    <AccordionItem className='border-b-0' key={exp.id} value={exp.id}>
                                        <h3 className="text-lg font-semibold text-text-primary break-words">{exp.company}</h3>
                                        <AccordionTrigger className="hover:no-underline">
                                            <div className="flex min-w-0 justify-between items-start text-left">
                                                <div className="min-w-0">
                                                    <p className='space-x-2 break-words'>
                                                        <span className="text-text-primary">
                                                            {exp.role} 
                                                        </span> 
                                                        <span className="text-text-secondary">
                                                            ({exp.startDate} - {exp.endDate})
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>
                                        </AccordionTrigger>
                                        <AccordionContent>
                                            <p className="break-words whitespace-pre-line">{exp.description}</p>
                                        </AccordionContent>
                                    </AccordionItem>
                                    {exp.contract && (
                                        <span className="px-2 py-1 text-text-secondary text-center text-sm font-medium">
                                            {t('contract')}
                                        </span>
                                    )}

                                    <div className="flex flex-wrap gap-2 mt-3">
                                        {exp.skills.map((skill, i) => (
                                            <span
                                                key={i}
                                                className="px-2 py-1 text-text-brand text-center border rounded-xl text-sm font-medium"
                                            >
                                                {skill}
                                            </span>
                                        ))}
                                    </div>
                                </Fragment>
                            ))}
                        </Accordion>
                    )}
                </section>
            </div>

            {/* Skill Modal - Only render for own profile */}
            {isOwnProfile && (
                <Dialog open={showSkillModal} onOpenChange={handleSkillModalClose}>
                    <DialogContent className="max-h-[85vh] w-[90vw] overflow-y-auto sm:max-w-[500px]">
                        <DialogHeader>
                            <DialogTitle>{t('addNewSkill')}</DialogTitle>
                        </DialogHeader>
                        
                        <div className="py-4">
                            <SkillPicker
                                taxonomy={taxonomy}
                                selected={selectedSkills}
                                onChange={setSelectedSkills}
                                haveCodes={haveSkillCodes}
                                idPrefix="profile-skill"
                            />
                        </div>

                        <DialogFooter>
                            <div className="flex items-center space-x-2 justify-end">
                                <ButtonType3 
                                    onClick={handleSkillModalClose}
                                    disabled={addingSkills}
                                >
                                    {t('cancel')}
                                </ButtonType3>
                                <ButtonType2
                                    onClick={addSkills}
                                    disabled={selectedSkills.length === 0 || addingSkills}
                                >
                                    {addingSkills ? 'Adding...' : t('addSkill')}
                                </ButtonType2>
                            </div>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}

            {/* Work Experience Modal - Only render for own profile */}
            {isOwnProfile && (
                <AddWorkExperienceModal
                    isOpen={showExperienceModal}
                    onClose={handleExperienceModalClose}
                />
            )}

            {/* Remove skill confirmation - Only render for own profile */}
            {isOwnProfile && (
                <ConfirmationModal
                    open={removeSkillModalOpen}
                    onCancel={() => { setRemoveSkillModalOpen(false); setSkillIdToRemove(null); }}
                    onConfirm={handleRemoveSkillConfirm}
                    title={t('removeSkillTitle') || 'Remove skill'}
                    description={t('removeSkillConfirm') || 'Are you sure you want to remove this skill?'}
                    confirmText={tCommon('remove') || 'Remove'}
                    confirmVariant="destructive"
                    isLoading={isRemovingSkill}
                />
            )}
        </>
    );
}