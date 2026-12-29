// pack.mjs'in topladığı karakterler, klipler ve çevre parçaları
const HERO = (up, stand = 'Idle') => ({
    run: { low: 'Running_A', up, cycles: 2 }, stand: { low: stand, up, cycles: 1 }, idle: 'Idle', cheer: 'Cheer', die: { low: 'Death_A', once: 1, speed: 1.2 }
});
const BONES = { walk: 'Walking_D_Skeletons', run: 'Running_C', rise: { low: 'Spawn_Ground_Skeletons', once: 1, speed: 1.6 }, hit: { low: 'Hit_A', once: 1 }, bite: '1H_Melee_Attack_Chop', die: { low: 'Death_C_Skeletons', once: 1, speed: 1.5 } };
export const CHARACTERS = {
    ranger: { file: 'Rogue_Hooded', parts: /^Rogue_Cape$/, tris: { body: 1500 }, extra: [['weapon', '2H_Crossbow', 320]], clips: HERO('2H_Ranged_Shooting') },
    barbarian: { file: 'Barbarian', parts: /_(Hat|Cape)$/, tris: { body: 1600 }, extra: [['weapon', '1H_Axe', 200]], clips: HERO('Throw') },
    knight: { file: 'Knight', parts: /_(Helmet|Cape)$/, tris: { body: 1600 }, extra: [['weapon', '1H_Sword', 200], ['shield', 'Badge_Shield', 160]], clips: HERO('1H_Melee_Attack_Slice_Horizontal') },
    mage: { file: 'Mage', parts: /_(Hat|Cape)$/, tris: { body: 1600 }, extra: [['weapon', '2H_Staff', 260]], clips: HERO('Spellcast_Shoot') },
    minion: { file: 'Skeleton_Minion', parts: /^$/, tris: { body: 1300 }, extra: [['weapon', 'Skeleton_Blade', 90]], clips: BONES },
    rogue: { file: 'Skeleton_Rogue', parts: /_(Hood|Cape)$/, tris: { body: 1400 }, extra: [['weapon', 'Skeleton_Blade', 90]], clips: BONES },
    warrior: { file: 'Skeleton_Warrior', parts: /_Helmet$/, tris: { body: 1500, full: 5200 }, extra: [['weapon', 'Skeleton_Axe', 260], ['shield', 'Skeleton_Shield_Large_A', 240, 'handslot.l']], clips: { ...BONES, idle: 'Idle_Combat', slam: { low: '1H_Melee_Attack_Jump_Chop', once: 1 }, spin: '2H_Melee_Attack_Spinning', taunt: { low: 'Taunt', once: 1 }, charge: 'Running_A' } },
    sorcerer: { file: 'Skeleton_Mage', parts: /_Hat$/, tris: { body: 1400, full: 4600 }, extra: [['weapon', 'Skeleton_Staff', 260]], clips: { ...BONES, idle: 'Idle_Combat', cast: { low: 'Spellcast_Shoot', once: 1 }, summon: { low: 'Spellcast_Summon', once: 1 }, long: { low: 'Spellcast_Long', once: 1 }, taunt: { low: 'Taunt', once: 1 } } }
};
export const PROPS = {
    // Yeşil Vadi
    treeA: ['tree_single_A', 220], treeB: ['tree_single_B', 220], treesA: ['trees_A_medium', 420], treesB: ['trees_B_medium', 420], rockA: ['rock_single_A', 90], rockC: ['rock_single_C', 90], hill: ['hills_A_trees', 700], tent: ['tent', 260], mountain: ['mountain_A_grass_trees', 700], tower: ['building_tower_A_blue', 700], fenceStone: ['fence_stone_straight', 160], home: ['building_home_A_blue', 700], windmill: ['building_windmill_blue', 900],
    // Lanetli Mezarlık
    deadLarge: ['tree_dead_large', 420], deadMedium: ['tree_dead_medium', 320], pineOrange: ['tree_pine_orange_large', 300], graveA: ['grave_A', 260], graveB: ['grave_B', 260], markerA: ['gravemarker_A', 160], stone: ['gravestone', 160], crypt: ['crypt', 900], lantern: ['post_lantern', 320], pumpkin: ['pumpkin_orange_jackolantern', 260], fence: ['fence', 220], skullPost: ['post_skull', 300], arch: ['arch', 500],
    // Buz Geçidi
    pine: ['tree_pine_yellow_large', 300], pineSmall: ['tree_pine_yellow_medium', 260], peak: ['mountain_B', 500],
    // Ateş Dağı
    pillar: ['pillar_decorated', 420], wallBroken: ['wall_broken', 400], torch: ['torch_lit', 220], rubble: ['rubble_large', 400], banner: ['banner_patternA_red', 220], column: ['column', 300], wall: ['wall', 260],
    // Yol
    tile: ['floor_tile_large', 160], tileRocks: ['floor_tile_large_rocks', 420], dirt: ['floor_dirt_large', 260],
    barrel: ['barrel_large', 280], barrelDeco: ['barrel_large_decorated', 340], crate: ['box_large', 200], chest: ['chest', 420], chestGold: ['chest_gold', 500], coin: ['coin', 60], keg: ['keg', 260], spikes: ['floor_tile_big_spikes', 300], barrier: ['barrier', 200], arrow: ['arrow', 60], axe: ['axe_1handed', 160], sword: ['sword_1handed', 160], bone: ['bone_A', 60], skull: ['skull', 160]
};
