export type JointId =
  | 'root_pelvis'
  | 'spine_lumbar'
  | 'spine_thoracic'
  | 'neck_cervical'
  | 'head_skull'
  | 'shoulder_l'
  | 'elbow_l'
  | 'hand_wrist_l'
  | 'shoulder_r'
  | 'elbow_r'
  | 'hand_wrist_r'
  | 'hip_knee_l'
  | 'ankle_foot_l'
  | 'hip_knee_r'
  | 'ankle_foot_r';

export type RigViewMode =
  | 'stand_ap'
  | 'chest_pa'
  | 'chest_lat'
  | 'hand_pa'
  | 'wrist_pa'
  | 'knee_ap'
  | 'cspine_lat'
  | 'skull_caldwell'
  | 'l_spine_ap';

export interface JointConstraint {
  id: JointId;
  parent: JointId | null;
  minDeg: number;
  maxDeg: number;
  defaultDeg: number;
}

/** Canonical 14-joint hierarchy & anatomical safe ROM bounds (matched to NEXT_PATIENT_POSITIONING.md). */
export const PATIENT_JOINT_CONSTRAINTS: Record<JointId, JointConstraint> = {
  root_pelvis: { id: 'root_pelvis', parent: null, minDeg: -45, maxDeg: 45, defaultDeg: 0 },
  spine_lumbar: { id: 'spine_lumbar', parent: 'root_pelvis', minDeg: -15, maxDeg: 15, defaultDeg: 0 },
  spine_thoracic: { id: 'spine_thoracic', parent: 'spine_lumbar', minDeg: -45, maxDeg: 45, defaultDeg: 0 },
  neck_cervical: { id: 'neck_cervical', parent: 'spine_thoracic', minDeg: -25, maxDeg: 25, defaultDeg: 0 },
  head_skull: { id: 'head_skull', parent: 'neck_cervical', minDeg: -30, maxDeg: 30, defaultDeg: 0 },
  shoulder_l: { id: 'shoulder_l', parent: 'spine_thoracic', minDeg: -135, maxDeg: 135, defaultDeg: 6 },
  elbow_l: { id: 'elbow_l', parent: 'shoulder_l', minDeg: -140, maxDeg: 140, defaultDeg: 10 },
  hand_wrist_l: { id: 'hand_wrist_l', parent: 'elbow_l', minDeg: -45, maxDeg: 45, defaultDeg: 0 },
  shoulder_r: { id: 'shoulder_r', parent: 'spine_thoracic', minDeg: -135, maxDeg: 135, defaultDeg: -6 },
  elbow_r: { id: 'elbow_r', parent: 'shoulder_r', minDeg: -140, maxDeg: 140, defaultDeg: -10 },
  hand_wrist_r: { id: 'hand_wrist_r', parent: 'elbow_r', minDeg: -45, maxDeg: 45, defaultDeg: 0 },
  hip_knee_l: { id: 'hip_knee_l', parent: 'root_pelvis', minDeg: -20, maxDeg: 95, defaultDeg: 0 },
  ankle_foot_l: { id: 'ankle_foot_l', parent: 'hip_knee_l', minDeg: -25, maxDeg: 25, defaultDeg: 0 },
  hip_knee_r: { id: 'hip_knee_r', parent: 'root_pelvis', minDeg: -20, maxDeg: 95, defaultDeg: 0 },
  ankle_foot_r: { id: 'ankle_foot_r', parent: 'hip_knee_r', minDeg: -25, maxDeg: 25, defaultDeg: 0 },
};

export function clampJointDeg(jointId: JointId, deg: number): number {
  const c = PATIENT_JOINT_CONSTRAINTS[jointId];
  return Math.max(c.minDeg, Math.min(c.maxDeg, deg));
}

export function quantizeDeg(deg: number, stepDeg = 5): number {
  const step = Math.max(1, stepDeg);
  return Math.round(deg / step) * step;
}

export interface TwoBoneIkResult {
  shoulderAngleDeg: number;
  elbowAngleDeg: number;
  elbowPos: { x: number; y: number };
  wristPos: { x: number; y: number };
}

/**
 * Deterministic analytic 2-bone IK solver (shoulder -> elbow -> wrist) using Law of Cosines.
 * Returns world-plane angles (degrees) + snapped pixel joint positions.
 */
export function solveTwoBoneIk(
  origin: { x: number; y: number },
  target: { x: number; y: number },
  lenUpper: number,
  lenLower: number,
  bendSign: 1 | -1 = 1,
): TwoBoneIkResult {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = Math.max(1, lenUpper + lenLower - 0.5);
  const minReach = Math.max(1, Math.abs(lenUpper - lenLower) + 0.5);
  const d = Math.max(minReach, Math.min(maxReach, rawDist || minReach));

  const baseAngle = Math.atan2(dy, dx);
  const cosShoulderOffset = Math.max(
    -1,
    Math.min(1, (lenUpper * lenUpper + d * d - lenLower * lenLower) / (2 * lenUpper * d)),
  );
  const shoulderRad = baseAngle + bendSign * Math.acos(cosShoulderOffset);

  const elbowPos = {
    x: origin.x + Math.cos(shoulderRad) * lenUpper,
    y: origin.y + Math.sin(shoulderRad) * lenUpper,
  };

  const cosElbowInner = Math.max(
    -1,
    Math.min(1, (lenUpper * lenUpper + lenLower * lenLower - d * d) / (2 * lenUpper * lenLower)),
  );
  const elbowWorldRad = shoulderRad - bendSign * (Math.PI - Math.acos(cosElbowInner));

  const wristPos = {
    x: elbowPos.x + Math.cos(elbowWorldRad) * lenLower,
    y: elbowPos.y + Math.sin(elbowWorldRad) * lenLower,
  };

  return {
    shoulderAngleDeg: (shoulderRad * 180) / Math.PI,
    elbowAngleDeg: (elbowWorldRad * 180) / Math.PI,
    elbowPos,
    wristPos,
  };
}

export interface PoseInput {
  viewMode: RigViewMode;
  rotationDeg: number;
  shouldersForward: boolean;
  metalRemoved: boolean;
  headTiltDeg?: number;
  fineSnap?: boolean;
}

export interface ResolvedPatientPose {
  facing: 'front' | 'back' | 'lat_l';
  showNecklace: boolean;
  torsoRotationDeg: number;
  torsoScaleX: number;
  headTiltDeg: number;
  leftArmTarget: { x: number; y: number };
  rightArmTarget: { x: number; y: number };
  armIKLeft: TwoBoneIkResult;
  armIKRight: TwoBoneIkResult;
  joints: Record<JointId, number>;
}

/** Converts procedure pose controls into articulated 14-joint pixel rig state + 2-bone IK arm targets. */
export function resolvePatientPose(input: PoseInput): ResolvedPatientPose {
  const step = input.fineSnap ? 2 : 5;
  const clampedRot = quantizeDeg(clampJointDeg('spine_thoracic', input.rotationDeg), step);
  const clampedHead = quantizeDeg(clampJointDeg('head_skull', input.headTiltDeg ?? 0), step);

  const isLat = input.viewMode === 'chest_lat' || input.viewMode === 'cspine_lat';
  const facing: ResolvedPatientPose['facing'] = isLat
    ? 'lat_l'
    : input.viewMode === 'stand_ap' || input.viewMode === 'knee_ap' || input.viewMode === 'l_spine_ap'
      ? 'front'
      : 'back';

  // Local torso space: origin (0,0) = feet ground center, chest top at y=-29, shoulders at (+-8, -28)
  const shoulderOriginL = facing === 'lat_l' ? { x: -1, y: -27 } : { x: -8, y: -27 };
  const shoulderOriginR = facing === 'lat_l' ? { x: 2, y: -27 } : { x: 8, y: -27 };

  let leftArmTarget = { x: -11, y: -15 };
  let rightArmTarget = { x: 11, y: -15 };

  if (input.viewMode === 'chest_pa' && input.shouldersForward) {
    // Hands resting on hips/bucky with elbows flared cleanly out (Bontrager PA Scapula clearance)
    leftArmTarget = { x: -10, y: -18 };
    rightArmTarget = { x: 10, y: -18 };
  } else if (input.viewMode === 'chest_lat') {
    // Arms extended forward clear of cheek/chin and lateral lung field
    leftArmTarget = { x: -15, y: -30 };
    rightArmTarget = { x: -12, y: -31 };
  } else if (input.viewMode === 'hand_pa' || input.viewMode === 'wrist_pa') {
    // One hand/wrist resting cleanly extended forward onto tabletop receptor
    leftArmTarget = { x: -12, y: -18 };
    rightArmTarget = { x: 10, y: -14 };
  } else if (input.viewMode === 'cspine_lat') {
    // Shoulders depressed symmetrically downward so C7-T1 clears shoulder contour
    leftArmTarget = { x: 1, y: -11 };
    rightArmTarget = { x: 3, y: -11 };
  } else if (input.viewMode === 'l_spine_ap') {
    // Hands resting away from lumbar ROI on supine tabletop
    leftArmTarget = { x: -13, y: -22 };
    rightArmTarget = { x: 13, y: -22 };
  }

  const armIKLeft = solveTwoBoneIk(shoulderOriginL, leftArmTarget, 7, 7, facing === 'lat_l' ? 1 : 1);
  const armIKRight = solveTwoBoneIk(shoulderOriginR, rightArmTarget, 7, 7, facing === 'lat_l' ? 1 : -1);

  // Perspective horizontal squash for subtle torso yaw (0..10 deg keeps clean 1px outline)
  const torsoScaleX = facing === 'lat_l' ? 1 : Math.max(0.84, Math.min(1, 1 - Math.abs(clampedRot) * 0.008));

  const joints: Record<JointId, number> = {
    root_pelvis: Math.round(clampedRot * 0.25),
    spine_lumbar: Math.round(clampedRot * 0.5),
    spine_thoracic: clampedRot,
    neck_cervical: input.viewMode === 'cspine_lat' ? 5 : 0,
    head_skull: input.viewMode === 'skull_caldwell' ? clampJointDeg('head_skull', clampedHead - 15) : clampedHead,
    shoulder_l: Math.round(armIKLeft.shoulderAngleDeg),
    elbow_l: Math.round(armIKLeft.elbowAngleDeg),
    hand_wrist_l: 0,
    shoulder_r: Math.round(armIKRight.shoulderAngleDeg),
    elbow_r: Math.round(armIKRight.elbowAngleDeg),
    hand_wrist_r: 0,
    hip_knee_l: 0,
    ankle_foot_l: 0,
    hip_knee_r: 0,
    ankle_foot_r: 0,
  };

  return {
    facing,
    showNecklace: facing === 'front' && !input.metalRemoved,
    torsoRotationDeg: clampedRot,
    torsoScaleX,
    headTiltDeg: joints.head_skull,
    leftArmTarget,
    rightArmTarget,
    armIKLeft,
    armIKRight,
    joints,
  };
}
