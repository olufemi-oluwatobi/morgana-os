//! The door between the kernel and its host. JSON in, JSON out. The kernel has no clock, no network, no storage and no
//! chance: the host hands it the time, and keeps the steps it returns.
mod space;
mod world;

use std::cell::RefCell;
use world::World;

thread_local!(static WORLD: RefCell<World> = RefCell::new(World::default()));

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 { Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8 }

/// # Safety
/// `ptr` and `len` must come from `alloc` or from `call`, once.
#[no_mangle]
pub unsafe extern "C" fn free(ptr: *mut u8, len: usize) { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len))) }

/// Takes the request (and frees it). Returns the answer's place and length, packed in one number.
/// # Safety
/// `ptr` and `len` must come from `alloc`.
#[no_mangle]
pub unsafe extern "C" fn call(ptr: *mut u8, len: usize) -> u64 {
    let ask = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len));
    let out = WORLD.with(|w| w.borrow_mut().handle(&ask)).into_bytes().into_boxed_slice();
    let n = out.len() as u64;
    ((Box::into_raw(out) as *mut u8 as usize as u64) << 32) | n
}
