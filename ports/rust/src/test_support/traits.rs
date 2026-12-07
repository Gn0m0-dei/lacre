use std::fmt::Debug;
use std::marker::PhantomData;

pub(crate) struct Probe<T>(PhantomData<T>);

pub(crate) trait NotClone {
    const CLONE: bool = false;
}

pub(crate) trait NotCopy {
    const COPY: bool = false;
}

pub(crate) trait NotPartialEq {
    const PARTIAL_EQ: bool = false;
}

pub(crate) trait NotDebug {
    const DEBUG: bool = false;
}

impl<T> NotClone for Probe<T> {}

impl<T> NotCopy for Probe<T> {}

impl<T> NotPartialEq for Probe<T> {}

impl<T> NotDebug for Probe<T> {}

impl<T: Clone> Probe<T> {
    pub(crate) const CLONE: bool = true;
}

impl<T: Copy> Probe<T> {
    pub(crate) const COPY: bool = true;
}

impl<T: PartialEq> Probe<T> {
    pub(crate) const PARTIAL_EQ: bool = true;
}

impl<T: Debug> Probe<T> {
    pub(crate) const DEBUG: bool = true;
}

mod tests;
